import { Document, isMap, isScalar, parseDocument, Scalar, type ToStringOptions } from 'yaml';

// The formats of a donut's files (bakery/kitchen/donut-folder/flavor.md): `donut.yaml` (the title and the status),
// `prep.md` (free Markdown) and the tasks `fry/<NN>-<slug>.yaml`. Pure: text in, model or text out. The only module
// that imports `yaml`.

/** Every value the `status` of a `donut.yaml` may take, in the order a donut goes through them. */
export const DONUT_STATUSES = ['planning', 'in_progress', 'done', 'archived', 'declined'] as const;
/** The status of a donut, read from its `donut.yaml`. */
export type DonutStatus = (typeof DONUT_STATUSES)[number];

/** Every value the `status` of a task file may take. A `skipped` task counts as finished. */
export const TASK_STATUSES = ['pending', 'in_progress', 'done', 'skipped'] as const;
/** The status of a task, read from its `fry/<NN>-<slug>.yaml`. */
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** The file that holds the title and the status of a donut, at the root of the donut's folder. */
export const DONUT_FILE = 'donut.yaml';
/** The Prep of a donut, at the root of the donut's folder. */
export const PLAN_FILE = 'prep.md';
/** The folder of a donut's tasks. */
export const FRY_DIR = 'fry';

/**
 * Thrown when a text cannot be read as a donut file: no frontmatter, invalid YAML, a field missing, empty or of
 * the wrong kind, or a status outside the allowed list. The message is the reason, written to be shown as is.
 *
 * @example
 * try {
 *   parsePlan(text);
 * } catch (e) {
 *   if (e instanceof InvalidDonutFileError) console.error(`prep.md: ${e.reason}`); // "prep.md: title is missing"
 * }
 */
export class InvalidDonutFileError extends Error {
  /**
   * Creates the error with its reason as the message.
   *
   * @param reason Why the file cannot be read, such as `title is missing` or `task is not valid YAML (...)`.
   */
  constructor(readonly reason: string) {
    super(reason);
    this.name = 'InvalidDonutFileError';
  }
}

// YAML 1.2 core (the default): unquoted dates stay text and `no` is not a boolean. Long lines are not folded.
const TO_STRING: ToStringOptions = { lineWidth: 0 };

const eolOf = (text: string): '\r\n' | '\n' => (text.includes('\r\n') ? '\r\n' : '\n');
const withEol = (text: string, eol: string): string => (eol === '\n' ? text : text.replace(/\r?\n/g, eol));

// ---------------------------------------------------------------------------------------------------------------
// Frontmatter

// The block between two `---` lines at the very start of the file (BOM and CRLF accepted).
const FRONTMATTER = /^(﻿?---\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/;
// Two `---` lines with nothing between them: a frontmatter, but not a map.
const EMPTY_FRONTMATTER = /^﻿?---\r?\n---[ \t]*(?:\r?\n|$)/;
const BOM = '﻿';

interface Frontmatter {
  head: string;
  yaml: string;
  close: string;
  body: string;
}

function splitFrontmatter(text: string): Frontmatter {
  const match = FRONTMATTER.exec(text);
  if (!match && EMPTY_FRONTMATTER.test(text)) {
    throw new InvalidDonutFileError('frontmatter is not a map');
  }
  if (!match) {
    throw new InvalidDonutFileError('no frontmatter between --- lines');
  }
  const [whole, head = '', yaml = '', close = ''] = match;
  return { head, yaml, close, body: text.slice(whole.length) };
}

/** Whether a text opens with a YAML frontmatter, as a `prep.md` of the old layout does. */
export const hasFrontmatter = (text: string): boolean => FRONTMATTER.test(text) || EMPTY_FRONTMATTER.test(text);

// ---------------------------------------------------------------------------------------------------------------
// YAML maps

function parseMap(text: string, what: string): Document.Parsed {
  const doc = parseDocument(text);
  const error = doc.errors[0];
  if (error) {
    throw new InvalidDonutFileError(`${what} is not valid YAML (${error.message.split('\n')[0]?.replace(/:$/, '')})`);
  }
  if (!isMap(doc.contents)) {
    throw new InvalidDonutFileError(`${what} is not a map`);
  }
  return doc;
}

// `loose`: a scalar number or boolean written by hand (`title: 2026`) is read as text; the file is not rewritten.
function readText(doc: Document, key: string, required: boolean, loose = false): string | undefined {
  const node = doc.get(key, true);
  if (node === undefined || (isScalar(node) && node.value === null)) {
    if (required) {
      throw new InvalidDonutFileError(`${key} is missing`);
    }
    return undefined;
  }
  if (loose && isScalar(node) && (typeof node.value === 'number' || typeof node.value === 'boolean')) {
    return String(node.value);
  }
  if (!isScalar(node) || typeof node.value !== 'string') {
    throw new InvalidDonutFileError(`${key} is not text`);
  }
  if (required && node.value.trim() === '') {
    throw new InvalidDonutFileError(`${key} is empty`);
  }
  return node.value;
}

function readStatus<S extends string>(doc: Document, allowed: readonly S[]): S {
  const value = readText(doc, 'status', true) as string;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new InvalidDonutFileError(`status ${value} is unknown (expected ${allowed.join(', ')})`);
  }
  return value as S;
}

// Changes a value in place when it is a scalar, so a comment on the same line (`status: pending # note`) stays.
function setText(doc: Document, key: string, value: string): void {
  const node = doc.get(key, true);
  if (isScalar(node)) {
    node.value = value;
  } else {
    doc.set(key, value);
  }
}

/**
 * Reads the YAML frontmatter of a Markdown file as a plain object, without checking any field. For Markdown files
 * that are not a `prep.md`, such as a Baker; for a `prep.md`, use {@link parsePlan}.
 *
 * The frontmatter is the block between two `---` lines at the very start of the text. A BOM before the first
 * `---` and CRLF line endings are accepted.
 *
 * @param text The whole content of the file.
 * @returns The keys and values of the frontmatter, as converted by `yaml` (YAML 1.2 core: `no` stays text).
 * @throws {InvalidDonutFileError} When there is no frontmatter, it is empty, it is not valid YAML or it is not a map.
 * @example
 * parseFrontmatterMap('---\nname: oven\nlevel: 2\n---\n# Oven\n'); // { name: 'oven', level: 2 }
 */
export function parseFrontmatterMap(text: string): Record<string, unknown> {
  return parseMap(splitFrontmatter(text).yaml, 'frontmatter').toJS() as Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------------------------
// donut.yaml

/** The fields of a `donut.yaml` that the CLI reads; any other key is kept but ignored. */
export interface DonutFields {
  /** The name of the donut. A number or boolean written by hand (`title: 2026`) is read as its text. */
  title: string;
  /** Where the donut is in its life. */
  status: DonutStatus;
}

/**
 * Reads and checks a `donut.yaml`.
 *
 * @param text The whole content of the `donut.yaml`.
 * @returns The title and the status of the donut.
 * @throws {InvalidDonutFileError} When the text is not a YAML map, the `title` is missing, empty or not text, or the
 * `status` is missing or not one of {@link DONUT_STATUSES}.
 * @example
 * parseDonut('title: Bake bread\nstatus: done\n'); // { title: 'Bake bread', status: 'done' }
 */
export function parseDonut(text: string): DonutFields {
  const doc = parseMap(text, 'donut.yaml');
  return { title: readText(doc, 'title', true, true) as string, status: readStatus(doc, DONUT_STATUSES) };
}

/**
 * Changes the status of a `donut.yaml` and stamps `updatedAt`, keeping the other keys, the comments, the line endings
 * and a BOM at the start. A missing `updatedAt` is added at the end.
 *
 * @param text The whole content of the `donut.yaml`.
 * @param status The new status.
 * @param now The moment written to `updatedAt`, in ISO 8601 (UTC).
 * @returns The new content of the file, or `text` itself when the status already is `status` (nothing to write).
 * @throws {InvalidDonutFileError} When the text is not a YAML map or its current `status` is missing or unknown.
 */
export function setDonutStatus(text: string, status: DonutStatus, now: Date): string {
  const doc = parseMap(text, 'donut.yaml');
  if (readStatus(doc, DONUT_STATUSES) === status) {
    return text;
  }
  setText(doc, 'status', status);
  setText(doc, 'updatedAt', now.toISOString());
  return (text.startsWith(BOM) ? BOM : '') + withEol(doc.toString(TO_STRING), eolOf(text));
}

/**
 * The hash of the accepted state a `donut.yaml` names (`accepted`), or undefined when the donut never had one.
 *
 * @param text The whole content of the `donut.yaml`.
 * @returns The hash.
 * @throws {InvalidDonutFileError} When the text is not a YAML map.
 */
export function acceptedHash(text: string): string | undefined {
  const value = parseMap(text, 'donut.yaml').get('accepted');
  return value === undefined || value === null ? undefined : String(value);
}

/**
 * Names the accepted state in a `donut.yaml`; every other key and comment is kept.
 *
 * @param text The whole content of the `donut.yaml`.
 * @param hash The hash of the accepted state.
 * @returns The new content of the file.
 * @throws {InvalidDonutFileError} When the text is not a YAML map.
 */
export function setAcceptedHash(text: string, hash: string): string {
  const doc = parseMap(text, 'donut.yaml');
  const value = new Scalar(hash);
  // Quoted: a hash made only of figures, or like `123e45678901`, is not a number.
  value.type = Scalar.QUOTE_DOUBLE;
  doc.set('accepted', value);
  return (text.startsWith(BOM) ? BOM : '') + withEol(doc.toString(TO_STRING), eolOf(text));
}

/**
 * Writes a new `donut.yaml`, with the keys in the order `title`, `status`, `createdAt`, `updatedAt` and LF endings.
 *
 * @param title The name of the donut, written as given (it is not trimmed nor checked).
 * @param status Where the donut starts.
 * @param now The moment written to `createdAt` and `updatedAt`, in ISO 8601 (UTC).
 * @returns The content of the file.
 * @example
 * newDonut('Bake bread', 'in_progress', new Date('2026-11-29T12:00:00Z'));
 * // title: Bake bread
 * // status: in_progress
 * // createdAt: 2026-11-29T12:00:00.000Z
 * // updatedAt: 2026-11-29T12:00:00.000Z
 */
export function newDonut(title: string, status: DonutStatus, now: Date): string {
  const stamp = now.toISOString();
  return new Document({ title, status, createdAt: stamp, updatedAt: stamp }).toString(TO_STRING);
}

/**
 * Splits the frontmatter of a `prep.md` of the old layout into a `donut.yaml` and the `prep.md` left: the frontmatter
 * as a map, every key kept, and the text after it, byte for byte (`fsd donut migrate`).
 *
 * @param text The whole content of the old `prep.md`.
 * @returns The `donut.yaml` text and the `prep.md` text with no frontmatter.
 * @throws {InvalidDonutFileError} When there is no frontmatter, it is not a YAML map, or its `title` or `status` is
 * missing or wrong.
 */
export function splitOldPlan(text: string): { donut: string; plan: string } {
  const parts = splitFrontmatter(text);
  const doc = parseMap(parts.yaml, 'frontmatter');
  readText(doc, 'title', true, true);
  readStatus(doc, DONUT_STATUSES);
  return { donut: doc.toString(TO_STRING), plan: parts.body };
}

// ---------------------------------------------------------------------------------------------------------------
// Tasks

/** The fields of a task file that the CLI reads; any other key is kept but ignored. */
export interface TaskFields {
  /** What the task does. A number or boolean written by hand is read as its text. */
  title: string;
  /** Where the task is. */
  status: TaskStatus;
  /** Free text about the task; absent when the file has no `description` or it is empty (`description:`). */
  description?: string;
}

/** The first line of a task file: the stage and its technical name, so an agent that opens it knows what it is. */
export const TASK_HEADER = '# Fry (TASK)';

// Only these names are tasks; anything else in `fry/` (notes, temporaries, `1-x.yaml`) is ignored.
const TASK_FILE = /^(\d{2,})-[a-z0-9-]+\.yaml$/;
// A task of the old layout, at the root of the donut's folder.
const OLD_TASK_FILE = /^fry-(\d{2,}-[a-z0-9-]+\.yaml)$/;

/**
 * Tells whether a file in a donut's `fry/` is a task, and which one. A task is named `<NN>-<slug>.yaml`: two figures or
 * more, a dash, then lowercase letters, numbers and dashes.
 *
 * @param fileName The name of the file, without the folder.
 * @returns The number of the task, or `undefined` when the file is not a task (it is then ignored).
 * @example
 * taskNumber('03-write-tests.yaml'); // 3
 * taskNumber('120-ship.yaml'); // 120
 * taskNumber('1-x.yaml'); // undefined: one figure
 * taskNumber('03-Write.yaml'); // undefined: uppercase
 */
export function taskNumber(fileName: string): number | undefined {
  const number = TASK_FILE.exec(fileName)?.[1];
  return number === undefined ? undefined : Number(number);
}

/**
 * The name a task of the old layout (`fry-NN-<slug>.yaml` at the root of the donut) takes under `fry/`.
 *
 * @param fileName The name of the file, without the folder.
 * @returns `<NN>-<slug>.yaml`, or `undefined` when the file is not an old task.
 * @example
 * oldTaskName('fry-03-write-tests.yaml'); // '03-write-tests.yaml'
 */
export const oldTaskName = (fileName: string): string | undefined => OLD_TASK_FILE.exec(fileName)?.[1];

/**
 * The number of a task as written in its file name and in messages: at least two figures.
 *
 * @param n The number of the task.
 * @returns `n` padded with zeros to two figures.
 * @example
 * taskLabel(7); // '07'
 * taskLabel(123); // '123'
 */
export const taskLabel = (n: number): string => String(n).padStart(2, '0');

/**
 * The file name of a task in `fry/`, the inverse of {@link taskNumber}.
 *
 * @param n The number of the task.
 * @param slug The slug of the task's title; it is not checked, so pass one made by the slug rules.
 * @returns `<NN>-<slug>.yaml`.
 * @example
 * taskFileName(3, 'write-tests'); // '03-write-tests.yaml'
 */
export const taskFileName = (n: number, slug: string): string => `${taskLabel(n)}-${slug}.yaml`;

/**
 * The first name for a file that is not taken: the name itself, or the suffix `-2`, `-3`, … before the extension
 * (`fsd donut migrate` never overwrites, bakery/kitchen/donut-folder/flavor.md A9).
 *
 * @param name The file name wanted, without the folder.
 * @param taken Whether a name is already used in the destination folder.
 * @returns The name to write.
 * @example
 * freeName('flavor.md', (n) => n === 'flavor.md' || n === 'flavor-2.md'); // 'flavor-3.md'
 * freeName('.notes', (n) => n === '.notes'); // '.notes-2'
 */
export function freeName(name: string, taken: (candidate: string) => boolean): string {
  if (!taken(name)) {
    return name;
  }
  const dot = name.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let n = 2; ; n++) {
    const candidate = `${stem}-${n}${ext}`;
    if (!taken(candidate)) {
      return candidate;
    }
  }
}

/**
 * Reads and checks a task file.
 *
 * @param text The whole content of the `fry/<NN>-<slug>.yaml`.
 * @returns The title, the status and, when there is one, the description.
 * @throws {InvalidDonutFileError} When the text is not a YAML map, the `title` is missing, empty or not text, the
 * `status` is missing or not one of {@link TASK_STATUSES}, or the `description` is present but not text.
 * @example
 * parseTask('title: Write tests\nstatus: pending\n'); // { title: 'Write tests', status: 'pending' }
 */
export function parseTask(text: string): TaskFields {
  const doc = parseMap(text, 'task');
  const description = readText(doc, 'description', false);
  return {
    title: readText(doc, 'title', true, true) as string,
    status: readStatus(doc, TASK_STATUSES),
    ...(description !== undefined ? { description } : {}),
  };
}

/**
 * Changes the status of a task and stamps `updatedAt`, keeping the other keys, the comments, the line endings and a
 * BOM at the start. A missing `updatedAt` is added at the end.
 *
 * @param text The whole content of the task file.
 * @param status The new status.
 * @param now The moment written to `updatedAt`, in ISO 8601 (UTC).
 * @returns The new content of the file, or `text` itself when the status already is `status` (nothing to write).
 * @throws {InvalidDonutFileError} When the text is not a YAML map or its current `status` is missing or unknown.
 */
export function setTaskStatus(text: string, status: TaskStatus, now: Date): string {
  const doc = parseMap(text, 'task');
  if (readStatus(doc, TASK_STATUSES) === status) {
    return text;
  }
  setText(doc, 'status', status);
  setText(doc, 'updatedAt', now.toISOString());
  // yaml reads a BOM but does not write it back.
  return (text.startsWith(BOM) ? BOM : '') + withEol(doc.toString(TO_STRING), eolOf(text));
}

/**
 * Writes a new task file: the `# Fry (TASK)` comment line, then `pending`, with the keys in the order `title`, `status`, `description`, `updatedAt`.
 * Line endings are LF.
 *
 * @param title What the task does, written as given.
 * @param description Free text about the task, or `undefined` for none. Text with line breaks is written as a YAML
 * literal block (`|-`), so it reads as typed.
 * @param now The moment written to `updatedAt`, in ISO 8601 (UTC).
 * @returns The content of the file.
 * @example
 * newTask('Write tests', 'unit first\nthen e2e', new Date('2026-11-29T12:00:00Z'));
 * // # Fry (TASK)
 * // title: Write tests
 * // status: pending
 * // description: |-
 * //   unit first
 * //   then e2e
 * // updatedAt: 2026-11-29T12:00:00.000Z
 */
export function newTask(title: string, description: string | undefined, now: Date): string {
  const doc = new Document({ title, status: 'pending' satisfies TaskStatus });
  if (description !== undefined) {
    const node = doc.createNode(description);
    if (description.includes('\n')) {
      node.type = Scalar.BLOCK_LITERAL;
    }
    doc.set('description', node);
  }
  doc.set('updatedAt', now.toISOString());
  return `${TASK_HEADER}\n${doc.toString(TO_STRING)}`;
}
