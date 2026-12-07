/**
 * Minimal QR Code encoder (ISO/IEC 18004), byte mode, versions 1–40.
 * No dependencies. Text is encoded as UTF-8.
 *
 *   import { encodeQR } from './qrcode.js';
 *   const qr = encodeQR('https://example.com/', { ecc: 'H' });
 *   qr.size;            // modules per side (without quiet zone)
 *   qr.get(x, y);       // true = dark module
 */

const ECC_LEVELS = ['L', 'M', 'Q', 'H'];
const FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

// Indexed [eccIndex][version]; index 0 is unused padding.
const ECC_CODEWORDS_PER_BLOCK = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
const NUM_ERROR_CORRECTION_BLOCKS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

/**
 * @param {string} text
 * @param {{ ecc?: 'L'|'M'|'Q'|'H', boostEcc?: boolean, minVersion?: number }} [options]
 *   ecc: minimum error correction level (default 'M').
 *   boostEcc: use a higher level when it fits in the same version (default true).
 */
export function encodeQR(text, options = {}) {
  const { ecc = 'M', boostEcc = true, minVersion = 1 } = options;
  let eccIndex = ECC_LEVELS.indexOf(ecc);
  if (eccIndex < 0) throw new Error(`Unknown error correction level: ${ecc}`);

  const data = new TextEncoder().encode(text);

  let version = minVersion;
  for (; ; version++) {
    if (version > 40) throw new RangeError('Text is too long for a QR code');
    if (dataBitsNeeded(data.length, version) <= numDataCodewords(version, eccIndex) * 8) break;
  }
  if (boostEcc) {
    while (eccIndex < 3 && dataBitsNeeded(data.length, version) <= numDataCodewords(version, eccIndex + 1) * 8) {
      eccIndex++;
    }
  }

  const codewords = addEccAndInterleave(buildDataCodewords(data, version, eccIndex), version, eccIndex);
  const matrix = new Matrix(version);
  matrix.drawFunctionPatterns(eccIndex);
  matrix.drawCodewords(codewords);

  // Pick the mask with the lowest penalty, as the standard requires.
  let bestMask = 0;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    matrix.applyMask(mask);
    matrix.drawFormatBits(eccIndex, mask);
    const penalty = matrix.penaltyScore();
    if (penalty < bestPenalty) {
      bestMask = mask;
      bestPenalty = penalty;
    }
    matrix.applyMask(mask); // XOR again to undo
  }
  matrix.applyMask(bestMask);
  matrix.drawFormatBits(eccIndex, bestMask);

  const { size, modules, isFunction } = matrix;
  return {
    version,
    size,
    ecc: ECC_LEVELS[eccIndex],
    mask: bestMask,
    /** True if the module at column x, row y is dark. */
    get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && modules[y * size + x] === 1,
    /** True if the module belongs to a fixed pattern (finder, timing, alignment, format). */
    isFunction: (x, y) => isFunction[y * size + x] === 1,
    /** Centers of the alignment patterns, as [x, y] pairs. */
    alignmentCenters: matrix.alignmentCenters(),
  };
}

function charCountBits(version) {
  return version <= 9 ? 8 : 16; // byte mode
}

function dataBitsNeeded(byteLength, version) {
  return 4 + charCountBits(version) + byteLength * 8;
}

function numRawDataModules(version) {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

function numDataCodewords(version, eccIndex) {
  return Math.floor(numRawDataModules(version) / 8)
    - ECC_CODEWORDS_PER_BLOCK[eccIndex][version] * NUM_ERROR_CORRECTION_BLOCKS[eccIndex][version];
}

function buildDataCodewords(data, version, eccIndex) {
  const bits = [];
  const append = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  append(0b0100, 4); // byte mode
  append(data.length, charCountBits(version));
  for (const b of data) append(b, 8);

  const capacityBits = numDataCodewords(version, eccIndex) * 8;
  append(0, Math.min(4, capacityBits - bits.length)); // terminator
  append(0, (8 - (bits.length % 8)) % 8); // byte align
  for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) append(pad, 8);

  const bytes = new Uint8Array(bits.length / 8);
  bits.forEach((bit, i) => { bytes[i >>> 3] |= bit << (7 - (i & 7)); });
  return bytes;
}

function addEccAndInterleave(data, version, eccIndex) {
  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[eccIndex][version];
  const blockEccLen = ECC_CODEWORDS_PER_BLOCK[eccIndex][version];
  const rawCodewords = Math.floor(numRawDataModules(version) / 8);
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
  const shortBlockLen = Math.floor(rawCodewords / numBlocks);

  const divisor = reedSolomonDivisor(blockEccLen);
  const blocks = [];
  for (let i = 0, k = 0; i < numBlocks; i++) {
    const dataLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
    const blockData = data.slice(k, k + dataLen);
    k += dataLen;
    const block = Array.from(blockData);
    if (i < numShortBlocks) block.push(0); // placeholder, skipped when interleaving
    block.push(...reedSolomonRemainder(blockData, divisor));
    blocks.push(block);
  }

  const result = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((block, j) => {
      if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) result.push(block[i]);
    });
  }
  return result;
}

function reedSolomonDivisor(degree) {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonRemainder(data, divisor) {
  const result = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let i = 0; i < result.length; i++) result[i] ^= gfMultiply(divisor[i], factor);
  }
  return result;
}

function gfMultiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

class Matrix {
  constructor(version) {
    this.version = version;
    this.size = version * 4 + 17;
    this.modules = new Uint8Array(this.size * this.size);
    this.isFunction = new Uint8Array(this.size * this.size);
  }

  setFunction(x, y, dark) {
    const i = y * this.size + x;
    this.modules[i] = dark ? 1 : 0;
    this.isFunction[i] = 1;
  }

  alignmentCenters() {
    if (this.version === 1) return [];
    const numAlign = Math.floor(this.version / 7) + 2;
    const step = Math.floor((this.version * 8 + numAlign * 3 + 5) / (numAlign * 4 - 4)) * 2;
    const positions = [6];
    for (let pos = this.size - 7; positions.length < numAlign; pos -= step) positions.splice(1, 0, pos);

    const last = positions.length - 1;
    const centers = [];
    positions.forEach((y, i) => positions.forEach((x, j) => {
      const overlapsFinder = (i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0);
      if (!overlapsFinder) centers.push([x, y]);
    }));
    return centers;
  }

  drawFunctionPatterns(eccIndex) {
    const { size } = this;
    for (let i = 0; i < size; i++) {
      this.setFunction(6, i, i % 2 === 0);
      this.setFunction(i, 6, i % 2 === 0);
    }
    this.drawFinder(3, 3);
    this.drawFinder(size - 4, 3);
    this.drawFinder(3, size - 4);
    for (const [x, y] of this.alignmentCenters()) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          this.setFunction(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    this.drawFormatBits(eccIndex, 0); // reserves the area; redrawn per mask
    this.drawVersion();
  }

  drawFinder(cx, cy) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= this.size || y >= this.size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        this.setFunction(x, y, dist !== 2 && dist !== 4);
      }
    }
  }

  drawFormatBits(eccIndex, mask) {
    const data = (FORMAT_BITS[ECC_LEVELS[eccIndex]] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) === 1;
    const { size } = this;

    for (let i = 0; i <= 5; i++) this.setFunction(8, i, bit(i));
    this.setFunction(8, 7, bit(6));
    this.setFunction(8, 8, bit(7));
    this.setFunction(7, 8, bit(8));
    for (let i = 9; i < 15; i++) this.setFunction(14 - i, 8, bit(i));

    for (let i = 0; i < 8; i++) this.setFunction(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) this.setFunction(8, size - 15 + i, bit(i));
    this.setFunction(8, size - 8, true); // the "dark module"
  }

  drawVersion() {
    if (this.version < 7) return;
    let rem = this.version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (this.version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = this.size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      this.setFunction(a, b, dark);
      this.setFunction(b, a, dark);
    }
  }

  drawCodewords(codewords) {
    const { size } = this;
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5; // skip the vertical timing pattern
      const upward = ((right + 1) & 2) === 0;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const y = upward ? size - 1 - vert : vert;
          const idx = y * size + x;
          if (!this.isFunction[idx] && i < codewords.length * 8) {
            this.modules[idx] = (codewords[i >>> 3] >>> (7 - (i & 7))) & 1;
            i++;
          }
        }
      }
    }
  }

  applyMask(mask) {
    const { size } = this;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let invert;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: throw new Error('Bad mask');
        }
        const idx = y * size + x;
        if (invert && !this.isFunction[idx]) this.modules[idx] ^= 1;
      }
    }
  }

  penaltyScore() {
    const { size, modules } = this;
    const at = (x, y) => modules[y * size + x];
    let result = 0;

    const scanLine = (get) => {
      let runColor = 0;
      let runLength = 0;
      const history = [0, 0, 0, 0, 0, 0, 0];
      const addHistory = (length) => {
        if (history[0] === 0) length += size; // light border before the first run
        history.pop();
        history.unshift(length);
      };
      const countFinderLike = () => {
        const n = history[1];
        const core = n > 0 && history[2] === n && history[3] === n * 3 && history[4] === n && history[5] === n;
        return (core && history[0] >= n * 4 && history[6] >= n ? 1 : 0)
          + (core && history[6] >= n * 4 && history[0] >= n ? 1 : 0);
      };
      for (let i = 0; i < size; i++) {
        const color = get(i);
        if (color === runColor) {
          runLength++;
          if (runLength === 5) result += 3;
          else if (runLength > 5) result++;
        } else {
          addHistory(runLength);
          if (!runColor) result += countFinderLike() * 40;
          runColor = color;
          runLength = 1;
        }
      }
      if (runColor) {
        addHistory(runLength);
        runLength = 0;
      }
      addHistory(runLength + size); // light border after the last run
      result += countFinderLike() * 40;
    };

    for (let y = 0; y < size; y++) scanLine((x) => at(x, y));
    for (let x = 0; x < size; x++) scanLine((y) => at(x, y));

    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = at(x, y);
        if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) result += 3;
      }
    }

    let dark = 0;
    for (const m of modules) dark += m;
    const total = size * size;
    result += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return result;
  }
}
