export const FIELD_SAMPLE_KEY = "cash-tropic:field-sample";
export const FIELD_CRITICAL_TEMPERATURE = 2.269;

export type FieldPhase = "ordered" | "critical" | "disordered" | "excavated";

export interface FieldMetrics {
  energy: number;
  entropy: number;
  freeEnergy: number;
  magnetization: number;
  domainWall: number;
  activeCells: number;
  phase: FieldPhase;
}

export interface FieldSample {
  version: 1;
  size: number;
  spins: number[];
  temperature: number;
  excavated: number;
  metrics: FieldMetrics;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const binaryEntropy = (value: number) => {
  if (value <= 0 || value >= 1) return 0;
  return -(value * Math.log(value) + (1 - value) * Math.log(1 - value));
};

function computeMetrics(
  spins: Int8Array | number[],
  size: number,
  temperature: number,
): FieldMetrics {
  let energy = 0;
  let magneticSum = 0;
  let activeCells = 0;
  let antiAligned = 0;
  let bonds = 0;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x;
      const spin = spins[index];
      if (spin === 0) continue;

      activeCells += 1;
      magneticSum += spin;
      const right = y * size + ((x + 1) % size);
      const down = ((y + 1) % size) * size + x;

      for (const neighbor of [right, down]) {
        const other = spins[neighbor];
        if (other === 0) continue;
        bonds += 1;
        energy -= spin * other;
        if (spin !== other) antiAligned += 1;
      }
    }
  }

  const divisor = Math.max(1, activeCells);
  const domainWall = bonds > 0 ? antiAligned / bonds : 0;
  const entropy = binaryEntropy(domainWall);
  const energyPerCell = energy / divisor;
  const phase: FieldPhase =
    activeCells < spins.length * 0.2
      ? "excavated"
      : temperature < FIELD_CRITICAL_TEMPERATURE - 0.25
        ? "ordered"
        : temperature > FIELD_CRITICAL_TEMPERATURE + 0.25
          ? "disordered"
          : "critical";

  return {
    energy: energyPerCell,
    entropy,
    freeEnergy: energyPerCell - temperature * entropy,
    magnetization: Math.abs(magneticSum) / divisor,
    domainWall,
    activeCells,
    phase,
  };
}

export class FieldSimulation {
  readonly size: number;
  spins: Int8Array;
  temperature = FIELD_CRITICAL_TEMPERATURE;
  excavated = 0;
  flow = 0;
  heat = 0;
  score = 0;
  metrics: FieldMetrics;
  private rngState: number;

  constructor(size = 48, seed = 1337) {
    if (!Number.isInteger(size) || size < 8 || size > 96) {
      throw new Error("Field size must be an integer between 8 and 96");
    }
    this.size = size;
    this.spins = new Int8Array(size * size);
    this.rngState = seed >>> 0;
    this.metrics = computeMetrics(this.spins, this.size, this.temperature);
    this.randomize();
  }

  private rand() {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  randomize() {
    for (let index = 0; index < this.spins.length; index += 1) {
      this.spins[index] = this.rand() < 0.5 ? -1 : 1;
    }
    this.excavated = 0;
    this.flow = 0;
    this.heat = 0;
    this.score = 0;
    this.measure();
  }

  setTemperature(value: number) {
    this.temperature = clamp(value, 0.2, 5);
    this.measure();
  }

  quench() {
    this.setTemperature(0.4);
  }

  heatShock() {
    this.setTemperature(4);
  }

  dig(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= this.spins.length) {
      return false;
    }
    if (this.spins[index] === 0) return false;
    this.spins[index] = 0;
    this.excavated += 1;
    this.score += 10;
    this.measure();
    return true;
  }

  seedCell(index: number, spin: -1 | 1) {
    if (!Number.isInteger(index) || index < 0 || index >= this.spins.length) {
      return false;
    }
    if (this.spins[index] !== 0) return false;
    this.spins[index] = spin;
    this.excavated -= 1;
    this.measure();
    return true;
  }

  step(sweeps = 1) {
    const count = Math.max(1, Math.floor(sweeps));
    const attempts = count * this.size * this.size;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const index = Math.floor(this.rand() * this.spins.length);
      const spin = this.spins[index];
      if (spin === 0) continue;

      const x = index % this.size;
      const y = Math.floor(index / this.size);
      const neighbors = [
        y * this.size + ((x + this.size - 1) % this.size),
        y * this.size + ((x + 1) % this.size),
        ((y + this.size - 1) % this.size) * this.size + x,
        ((y + 1) % this.size) * this.size + x,
      ];
      let neighborSum = 0;
      for (const neighbor of neighbors) neighborSum += this.spins[neighbor];

      const deltaEnergy = 2 * spin * neighborSum;
      if (
        deltaEnergy <= 0 ||
        this.rand() < Math.exp(-deltaEnergy / this.temperature)
      ) {
        this.spins[index] = -spin;
      }
    }

    this.measure();
    const disorder = this.metrics.domainWall;
    this.heat = clamp(this.heat + (disorder * 1.4 - 0.7) * 0.08 * count, 0, 1);
    this.flow = clamp(
      this.flow + (disorder < 0.2 ? 0.08 : -0.08) * count,
      0,
      1,
    );
    if (disorder < 0.2) this.score += Math.round(this.flow * 2 * count);
  }

  measure() {
    this.metrics = computeMetrics(this.spins, this.size, this.temperature);
    return this.metrics;
  }

  snapshot(): FieldSample {
    return {
      version: 1,
      size: this.size,
      spins: Array.from(this.spins),
      temperature: this.temperature,
      excavated: this.excavated,
      metrics: { ...this.metrics },
    };
  }
}

export function parseFieldSample(value: string | null): FieldSample | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<FieldSample>;
    const size = parsed.size;
    const spins = parsed.spins;
    const temperature = parsed.temperature;

    if (
      parsed.version !== 1 ||
      !Number.isInteger(size) ||
      (size ?? 0) < 8 ||
      (size ?? 0) > 96 ||
      !Array.isArray(spins) ||
      spins.length !== (size ?? 0) * (size ?? 0) ||
      spins.some((spin) => spin !== -1 && spin !== 0 && spin !== 1) ||
      typeof temperature !== "number" ||
      !Number.isFinite(temperature) ||
      temperature < 0.2 ||
      temperature > 5
    ) {
      return null;
    }

    const validSpins = spins as number[];
    const validSize = size as number;
    const validTemperature = temperature as number;
    const typedSpins = Int8Array.from(validSpins);

    return {
      version: 1,
      size: validSize,
      spins: validSpins,
      temperature: validTemperature,
      excavated: validSpins.filter((spin) => spin === 0).length,
      metrics: computeMetrics(typedSpins, validSize, validTemperature),
    };
  } catch {
    return null;
  }
}

export function getFieldHeight(sample: FieldSample, index: number) {
  if (index < 0 || index >= sample.spins.length) return 0;
  const spin = sample.spins[index];
  if (spin === 0) return -0.85;

  const x = index % sample.size;
  const y = Math.floor(index / sample.size);
  const neighbors = [
    y * sample.size + ((x + sample.size - 1) % sample.size),
    y * sample.size + ((x + 1) % sample.size),
    ((y + sample.size - 1) % sample.size) * sample.size + x,
    ((y + 1) % sample.size) * sample.size + x,
  ];
  let aligned = 0;
  let occupied = 0;

  for (const neighbor of neighbors) {
    const other = sample.spins[neighbor];
    if (other === 0) continue;
    occupied += 1;
    if (other === spin) aligned += 1;
  }

  return spin * 0.3 + (occupied > 0 ? aligned / occupied : 0) * 0.25;
}
