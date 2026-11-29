import { Document, isMap, isScalar, parseDocument, Scalar, type ToStringOptions } from 'yaml';

// The formats of a task's files (SPEC 4.5): `plan.md` (YAML frontmatter + free Markdown body) and the steps
// `NN-<slug>.yaml`. Pure: text in, model or text out. The only module that imports `yaml`.

/** Every value the `status` of a `plan.md` may take, in the order a task goes through them. */
export const TASK_STATUSES = ['in_progress', 'done', 'archived'] as const;
/** The status of a task, read from the frontmatter of its `plan.md`. */
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Every value the `status` of a step file may take. A `skipped` step counts as finished. */
export const STEP_STATUSES = ['pending', 'in_progress', 'done', 'skipped'] as const;
/** The status of a step, read from its `NN-<slug>.yaml`. */
export type StepStatus = (typeof STEP_STATUSES)[number];

/** The name of the file that describes a task, at the root of the task's folder. */
export const PLAN_FILE = 'plan.md';

/**
 * Thrown when a text cannot be read as a task file: no frontmatter, invalid YAML, a field missing, empty or of
 * the wrong kind, or a status outside the allowed list. The message is the reason, written to be shown as is.
 *
 * @example
 * try {
 *   parsePlan(text);
 * } catch (e) {
 *   if (e instanceof InvalidTaskFileError) console.error(`plan.md: ${e.reason}`); // "plan.md: title is missing"
 * }
 */
export class InvalidTaskFileError extends Error {
  /**
   * Creates the error with its reason as the message.
   *
   * @param reason Why the file cannot be read, such as `title is missing` or `step is not valid YAML (...)`.
   */
  constructor(readonly reason: string) {
    super(reason);
    this.name = 'InvalidTaskFileError';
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
    throw new InvalidTaskFileError('frontmatter is not a map');
  }
  if (!match) {
    throw new InvalidTaskFileError('no frontmatter between --- lines');
  }
  const [whole, head = '', yaml = '', close = ''] = match;
  return { head, yaml, close, body: text.slice(whole.length) };
}

// ---------------------------------------------------------------------------------------------------------------
// YAML maps

function parseMap(text: string, what: string): Document.Parsed {
  const doc = parseDocument(text);
  const error = doc.errors[0];
  if (error) {
    throw new InvalidTaskFileError(`${what} is not valid YAML (${error.message.split('\n')[0]?.replace(/:$/, '')})`);
  }
  if (!isMap(doc.contents)) {
    throw new InvalidTaskFileError(`${what} is not a map`);
  }
  return doc;
}

// `loose`: a scalar number or boolean written by hand (`title: 2026`) is read as text; the file is not rewritten.
function readText(doc: Document, key: string, required: boolean, loose = false): string | undefined {
  const node = doc.get(key, true);
  if (node === undefined || (isScalar(node) && node.value === null)) {
    if (required) {
      throw new InvalidTaskFileError(`${key} is missing`);
    }
    return undefined;
  }
  if (loose && isScalar(node) && (typeof node.value === 'number' || typeof node.value === 'boolean')) {
    return String(node.value);
  }
  if (!isScalar(node) || typeof node.value !== 'string') {
    throw new InvalidTaskFileError(`${key} is not text`);
  }
  if (required && node.value.trim() === '') {
    throw new InvalidTaskFileError(`${key} is empty`);
  }
  return node.value;
}

function readStatus<S extends string>(doc: Document, allowed: readonly S[]): S {
  const value = readText(doc, 'status', true) as string;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new InvalidTaskFileError(`status ${value} is unknown (expected ${allowed.join(', ')})`);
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
 * that are not a `plan.md`, such as a Baker; for a `plan.md`, use {@link parsePlan}.
 *
 * The frontmatter is the block between two `---` lines at the very start of the text. A BOM before the first
 * `---` and CRLF line endings are accepted.
 *
 * @param text The whole content of the file.
 * @returns The keys and values of the frontmatter, as converted by `yaml` (YAML 1.2 core: `no` stays text).
 * @throws {InvalidTaskFileError} When there is no frontmatter, it is empty, it is not valid YAML or it is not a map.
 * @example
 * parseFrontmatterMap('---\nname: oven\nlevel: 2\n---\n# Oven\n'); // { name: 'oven', level: 2 }
 */
export function parseFrontmatterMap(text: string): Record<string, unknown> {
  return parseMap(splitFrontmatter(text).yaml, 'frontmatter').toJS() as Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------------------------
// plan.md

/** The fields of a `plan.md` that the CLI reads; any other key of the frontmatter is kept but ignored. */
export interface PlanFields {
  /** The name of the task. A number or boolean written by hand (`title: 2026`) is read as its text. */
  title: string;
  /** Where the task is in its life. */
  status: TaskStatus;
}

/**
 * Reads and checks the frontmatter of a `plan.md`. The Markdown body is not read.
 *
 * @param text The whole content of the `plan.md`.
 * @returns The title and the status of the task.
 * @throws {InvalidTaskFileError} When the frontmatter is missing or not a YAML map, the `title` is missing, empty or
 * not text, or the `status` is missing or not one of {@link TASK_STATUSES}.
 * @example
 * parsePlan('---\ntitle: Bake bread\nstatus: done\n---\n'); // { title: 'Bake bread', status: 'done' }
 */
export function parsePlan(text: string): PlanFields {
  const doc = parseMap(splitFrontmatter(text).yaml, 'frontmatter');
  return { title: readText(doc, 'title', true, true) as string, status: readStatus(doc, TASK_STATUSES) };
}

/**
 * Changes the status of a `plan.md` and stamps `updatedAt`, changing nothing else: other keys, comments in the
 * frontmatter, the line endings and every byte of the Markdown body stay as they were. A missing `updatedAt` is
 * added at the end of the frontmatter.
 *
 * @param text The whole content of the `plan.md`.
 * @param status The new status.
 * @param now The moment written to `updatedAt`, in ISO 8601 (UTC).
 * @returns The new content of the file, or `text` itself when the status already is `status` (nothing to write).
 * @throws {InvalidTaskFileError} When the frontmatter is missing or not a YAML map, or its current `status` is
 * missing or unknown. The title is not checked.
 */
export function setPlanStatus(text: string, status: TaskStatus, now: Date): string {
  const parts = splitFrontmatter(text);
  const doc = parseMap(parts.yaml, 'frontmatter');
  if (readStatus(doc, TASK_STATUSES) === status) {
    return text;
  }
  setText(doc, 'status', status);
  setText(doc, 'updatedAt', now.toISOString());
  const yaml = doc.toString(TO_STRING).replace(/\n$/, '');
  return parts.head + withEol(yaml, eolOf(parts.head)) + parts.close + parts.body;
}

/**
 * Writes a new `plan.md` for a task that starts now: `in_progress`, with `createdAt` and `updatedAt` equal, and the
 * title repeated as the Markdown heading. Line endings are LF.
 *
 * @param title The name of the task, written as given (it is not trimmed nor checked).
 * @param now The moment written to `createdAt` and `updatedAt`, in ISO 8601 (UTC).
 * @returns The content of the file.
 * @example
 * newPlan('Bake bread', new Date('2026-11-29T12:00:00Z'));
 * // ---
 * // title: Bake bread
 * // status: in_progress
 * // createdAt: 2026-11-29T12:00:00.000Z
 * // updatedAt: 2026-11-29T12:00:00.000Z
 * // ---
 * //
 * // # Bake bread
 */
export function newPlan(title: string, now: Date): string {
  const stamp = now.toISOString();
  const doc = new Document({ title, status: 'in_progress' satisfies TaskStatus, createdAt: stamp, updatedAt: stamp });
  return `---\n${doc.toString(TO_STRING)}---\n\n# ${title}\n`;
}

// ---------------------------------------------------------------------------------------------------------------
// Steps

/** The fields of a step file that the CLI reads; any other key is kept but ignored. */
export interface StepFields {
  /** What the step does. A number or boolean written by hand is read as its text. */
  title: string;
  /** Where the step is. */
  status: StepStatus;
  /** Free text about the step; absent when the file has no `description` or it is empty (`description:`). */
  description?: string;
}

// Only these names are steps; anything else in the folder (notes, temporaries, `1-x.yaml`) is ignored.
const STEP_FILE = /^(\d{2,})-[a-z0-9-]+\.yaml$/;

/**
 * Tells whether a file in a task's folder is a step, and which one. A step is named `NN-<slug>.yaml`: two digits
 * or more, a dash, then lowercase letters, digits and dashes.
 *
 * @param fileName The name of the file, without the folder.
 * @returns The number of the step, or `undefined` when the file is not a step (it is then ignored).
 * @example
 * stepNumber('03-write-tests.yaml'); // 3
 * stepNumber('120-ship.yaml'); // 120
 * stepNumber('1-x.yaml'); // undefined: one digit
 * stepNumber('03-Write.yaml'); // undefined: uppercase
 */
export function stepNumber(fileName: string): number | undefined {
  const digits = STEP_FILE.exec(fileName)?.[1];
  return digits === undefined ? undefined : Number(digits);
}

/**
 * The number of a step as written in its file name and in messages: at least two digits.
 *
 * @param n The number of the step.
 * @returns `n` padded with zeros to two digits.
 * @example
 * stepLabel(7); // '07'
 * stepLabel(123); // '123'
 */
export const stepLabel = (n: number): string => String(n).padStart(2, '0');

/**
 * The file name of a step, the inverse of {@link stepNumber}.
 *
 * @param n The number of the step.
 * @param slug The slug of the step's title; it is not checked, so pass one made by the slug rules.
 * @returns `NN-<slug>.yaml`.
 * @example
 * stepFileName(3, 'write-tests'); // '03-write-tests.yaml'
 */
export const stepFileName = (n: number, slug: string): string => `${stepLabel(n)}-${slug}.yaml`;

/**
 * Reads and checks a step file.
 *
 * @param text The whole content of the `NN-<slug>.yaml`.
 * @returns The title, the status and, when there is one, the description.
 * @throws {InvalidTaskFileError} When the text is not a YAML map, the `title` is missing, empty or not text, the
 * `status` is missing or not one of {@link STEP_STATUSES}, or the `description` is present but not text.
 * @example
 * parseStep('title: Write tests\nstatus: pending\n'); // { title: 'Write tests', status: 'pending' }
 */
export function parseStep(text: string): StepFields {
  const doc = parseMap(text, 'step');
  const description = readText(doc, 'description', false);
  return {
    title: readText(doc, 'title', true, true) as string,
    status: readStatus(doc, STEP_STATUSES),
    ...(description !== undefined ? { description } : {}),
  };
}

/**
 * Changes the status of a step and stamps `updatedAt`, keeping the other keys, the comments, the line endings and a
 * BOM at the start. A missing `updatedAt` is added at the end.
 *
 * @param text The whole content of the step file.
 * @param status The new status.
 * @param now The moment written to `updatedAt`, in ISO 8601 (UTC).
 * @returns The new content of the file, or `text` itself when the status already is `status` (nothing to write).
 * @throws {InvalidTaskFileError} When the text is not a YAML map or its current `status` is missing or unknown.
 */
export function setStepStatus(text: string, status: StepStatus, now: Date): string {
  const doc = parseMap(text, 'step');
  if (readStatus(doc, STEP_STATUSES) === status) {
    return text;
  }
  setText(doc, 'status', status);
  setText(doc, 'updatedAt', now.toISOString());
  // yaml reads a BOM but does not write it back.
  return (text.startsWith(BOM) ? BOM : '') + withEol(doc.toString(TO_STRING), eolOf(text));
}

/**
 * Writes a new step file: `pending`, with the keys in the order `title`, `status`, `description`, `updatedAt`.
 * Line endings are LF.
 *
 * @param title What the step does, written as given.
 * @param description Free text about the step, or `undefined` for none. Text with line breaks is written as a YAML
 * literal block (`|-`), so it reads as typed.
 * @param now The moment written to `updatedAt`, in ISO 8601 (UTC).
 * @returns The content of the file.
 * @example
 * newStep('Write tests', 'unit first\nthen e2e', new Date('2026-11-29T12:00:00Z'));
 * // title: Write tests
 * // status: pending
 * // description: |-
 * //   unit first
 * //   then e2e
 * // updatedAt: 2026-11-29T12:00:00.000Z
 */
export function newStep(title: string, description: string | undefined, now: Date): string {
  const doc = new Document({ title, status: 'pending' satisfies StepStatus });
  if (description !== undefined) {
    const node = doc.createNode(description);
    if (description.includes('\n')) {
      node.type = Scalar.BLOCK_LITERAL;
    }
    doc.set('description', node);
  }
  doc.set('updatedAt', now.toISOString());
  return doc.toString(TO_STRING);
}
