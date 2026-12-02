// Grundkurs für Totalanfänger: Schnittstelle. Eine Aufgabe ist ein Puzzle (siehe puzzles.ts), gespeichert wird getrennt von den Rätseln.
// Der Inhalt (Lektionen) entsteht in einem anderen Zweig; solange BASICS leer ist, blenden Lernen-Seite und Einführung den Kurs aus.
import type { LocalizedText, Puzzle } from './puzzles.ts';
import { readJson } from './storage.ts';

export type BasicsId = 'pieces' | 'capture' | 'check' | 'mate' | 'castle' | 'enpassant' | 'promotion' | 'stalemate';

export interface BasicsLesson {
  id: BasicsId;
  title: LocalizedText;
  /** Kurze Erklärung vor den Aufgaben. */
  intro: LocalizedText;
  /** Aufgaben, ids global eindeutig mit Präfix 'b-<lesson>-<n>'. */
  tasks: readonly Puzzle[];
}

export const BASICS: readonly BasicsLesson[] = [];
export const BASICS_TASKS: readonly Puzzle[] = BASICS.flatMap((l) => l.tasks);
export const BASICS_KEY = 's27:basics';

const IDS = new Set(BASICS_TASKS.map((p) => p.id));
/** Gelöste Grundkurs-Aufgaben, gegen die bekannten ids geprüft (gespeicherte Werte sind fremde Eingaben). */
export const readBasicsSolved = (): string[] =>
  readJson<string[]>(BASICS_KEY, [], (raw) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && IDS.has(x)) : []));

/** Lektion einer Aufgabe, falls sie die erste ihrer Lektion ist (dann zeigt PuzzleView vorher die Erklärung). */
export const lessonStartingWith = (id: string): BasicsLesson | undefined => BASICS.find((l) => l.tasks[0]?.id === id);
