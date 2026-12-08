import { formatCpuUnits, formatMemoryMib } from '../task-definitions-format';

export interface SizeOption {
  value: string;
  label: string;
}

const MIB_PER_GB = 1024;

function gigabyteSteps(first: number, last: number, step: number): number[] {
  const steps: number[] = [];
  for (let gigabytes = first; gigabytes <= last; gigabytes += step) steps.push(gigabytes);
  return steps;
}

/** The Fargate CPU and memory pairs; Memory lists only the values valid for the chosen CPU. */
const FARGATE_TASK_SIZES: readonly { cpu: number; memoryGb: readonly number[] }[] = [
  { cpu: 256, memoryGb: [0.5, 1, 2] },
  { cpu: 512, memoryGb: gigabyteSteps(1, 4, 1) },
  { cpu: 1024, memoryGb: gigabyteSteps(2, 8, 1) },
  { cpu: 2048, memoryGb: gigabyteSteps(4, 16, 1) },
  { cpu: 4096, memoryGb: gigabyteSteps(8, 30, 1) },
  { cpu: 8192, memoryGb: gigabyteSteps(16, 60, 4) },
  { cpu: 16384, memoryGb: gigabyteSteps(32, 120, 8) },
];

export const DEFAULT_TASK_CPU = '1024';
export const DEFAULT_TASK_MEMORY = '3072';

export const CPU_OPTIONS: readonly SizeOption[] = FARGATE_TASK_SIZES.map(({ cpu }) => ({
  value: String(cpu),
  label: formatCpuUnits(cpu),
}));

function memoryValuesFor(cpu: string): string[] {
  const size = FARGATE_TASK_SIZES.find((entry) => String(entry.cpu) === cpu);
  return (size?.memoryGb ?? []).map((gigabytes) => String(gigabytes * MIB_PER_GB));
}

/** A value outside the table (a revision registered with JSON) stays listed, so it is kept. */
function withCurrent(options: SizeOption[], current: string, format: (value: string) => string) {
  if (!current || options.some((option) => option.value === current)) return options;
  return [...options, { value: current, label: format(current) }];
}

export function cpuOptions(current: string): SizeOption[] {
  return withCurrent([...CPU_OPTIONS], current, formatCpuUnits);
}

export function memoryOptions(cpu: string, current: string): SizeOption[] {
  const options = memoryValuesFor(cpu).map((value) => ({ value, label: formatMemoryMib(value) }));
  return withCurrent(options, current, formatMemoryMib);
}

/** The memory to keep after a CPU change: the same value when still valid, else the smallest. */
export function memoryAfterCpuChange(cpu: string, memory: string): string {
  const values = memoryValuesFor(cpu);
  return values.includes(memory) ? memory : (values[0] ?? memory);
}

export interface OperatingSystemOption {
  /** operatingSystemFamily/cpuArchitecture */
  value: string;
  label: string;
}

export const DEFAULT_OPERATING_SYSTEM = 'LINUX/X86_64';

export const OPERATING_SYSTEM_OPTIONS: readonly OperatingSystemOption[] = [
  { value: 'LINUX/X86_64', label: 'Linux/X86_64' },
  { value: 'LINUX/ARM64', label: 'Linux/ARM64' },
  { value: 'WINDOWS_SERVER_2025_FULL/X86_64', label: 'Windows Server 2025 Full/X86_64' },
  { value: 'WINDOWS_SERVER_2025_CORE/X86_64', label: 'Windows Server 2025 Core/X86_64' },
  { value: 'WINDOWS_SERVER_2022_FULL/X86_64', label: 'Windows Server 2022 Full/X86_64' },
  { value: 'WINDOWS_SERVER_2022_CORE/X86_64', label: 'Windows Server 2022 Core/X86_64' },
  { value: 'WINDOWS_SERVER_2019_FULL/X86_64', label: 'Windows Server 2019 Full/X86_64' },
  { value: 'WINDOWS_SERVER_2019_CORE/X86_64', label: 'Windows Server 2019 Core/X86_64' },
];
