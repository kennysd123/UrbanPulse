import type { OwnerBlock, OwnerBlockDraft } from "../types/disponibilidad";

export function isValidGregorianDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTimeHHmm(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function compareCivilInstant(
  a: { fecha: string; hora: string },
  b: { fecha: string; hora: string },
): number {
  const ka = `${a.fecha}T${a.hora}`;
  const kb = `${b.fecha}T${b.hora}`;
  if (ka < kb) return -1;
  if (ka > kb) return 1;
  return 0;
}

export function intervalKey(b: OwnerBlockDraft): string {
  return `${b.inicio.fecha}T${b.inicio.hora}|${b.fin.fecha}T${b.fin.hora}`;
}

export function sortBlocks(blocks: OwnerBlockDraft[]): OwnerBlockDraft[] {
  return [...blocks].sort((a, b) => {
    const startCmp = compareCivilInstant(a.inicio, b.inicio);
    return startCmp !== 0 ? startCmp : compareCivilInstant(a.fin, b.fin);
  });
}

export function sameBlockSet(a: OwnerBlockDraft[], b: OwnerBlockDraft[]): boolean {
  if (a.length !== b.length) return false;
  const sa = sortBlocks(a);
  const sb = sortBlocks(b);
  return sa.every((item, i) => intervalKey(item) === intervalKey(sb[i]));
}

export function validateBlockSet(configuredDate: string, blocks: OwnerBlockDraft[]): string[] {
  const errors: string[] = [];
  if (!isValidGregorianDate(configuredDate)) {
    errors.push("La fecha configurada no es una fecha gregoriana válida.");
    return errors;
  }
  if (blocks.length === 0) {
    errors.push("El conjunto propuesto no puede quedar vacío; debe incluir al menos un bloque.");
    return errors;
  }

  blocks.forEach((b, index) => {
    const label = `Bloque ${index + 1}`;
    if (b.inicio.fecha !== configuredDate) {
      errors.push(`${label}: la fecha de inicio debe pertenecer a ${configuredDate}.`);
    }
    if (!isValidTimeHHmm(b.inicio.hora)) {
      errors.push(`${label}: la hora de inicio debe tener formato HH:mm válido.`);
    }
    if (!isValidGregorianDate(b.fin.fecha)) {
      errors.push(`${label}: la fecha de fin debe ser una fecha gregoriana válida.`);
    }
    if (!isValidTimeHHmm(b.fin.hora)) {
      errors.push(`${label}: la hora de fin debe tener formato HH:mm válido.`);
    }
    if (
      isValidGregorianDate(b.inicio.fecha) &&
      isValidTimeHHmm(b.inicio.hora) &&
      isValidGregorianDate(b.fin.fecha) &&
      isValidTimeHHmm(b.fin.hora) &&
      compareCivilInstant(b.fin, b.inicio) <= 0
    ) {
      errors.push(`${label}: el fin debe ser estrictamente posterior al inicio.`);
    }
  });

  if (errors.length > 0) return errors;

  const sorted = sortBlocks(blocks);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (intervalKey(prev) === intervalKey(curr)) {
      errors.push(`Bloque duplicado: ${curr.inicio.hora} – ${curr.fin.hora} (${curr.fin.fecha}).`);
    } else if (compareCivilInstant(curr.inicio, prev.fin) < 0) {
      errors.push(
        `Solapamiento interno entre ${prev.inicio.hora}–${prev.fin.hora} y ${curr.inicio.hora}–${curr.fin.hora}.`,
      );
    }
  }

  return errors;
}

export type BlockChangeSummary = {
  added: OwnerBlockDraft[];
  removed: OwnerBlockDraft[];
  modified: { before: OwnerBlockDraft; after: OwnerBlockDraft }[];
  hasChanges: boolean;
};

export function summarizeBlockChanges(original: OwnerBlock[], draft: OwnerBlockDraft[]): BlockChangeSummary {
  const origSorted = sortBlocks(original.map((b) => ({ inicio: b.inicio, fin: b.fin })));
  const draftSorted = sortBlocks(draft);
  const origKeys = new Set(origSorted.map(intervalKey));
  const draftKeys = new Set(draftSorted.map(intervalKey));

  const removedOnly = origSorted.filter((b) => !draftKeys.has(intervalKey(b)));
  const addedOnly = draftSorted.filter((b) => !origKeys.has(intervalKey(b)));

  const modified: { before: OwnerBlockDraft; after: OwnerBlockDraft }[] = [];
  const usedAdded = new Set<number>();
  const removed: OwnerBlockDraft[] = [];

  for (const oldBlock of removedOnly) {
    const matchIdx = addedOnly.findIndex(
      (newBlock, idx) =>
        !usedAdded.has(idx) &&
        (compareCivilInstant(newBlock.inicio, oldBlock.inicio) === 0 ||
          compareCivilInstant(newBlock.fin, oldBlock.fin) === 0),
    );
    if (matchIdx >= 0) {
      usedAdded.add(matchIdx);
      modified.push({ before: oldBlock, after: addedOnly[matchIdx] });
    } else {
      removed.push(oldBlock);
    }
  }

  const added = addedOnly.filter((_, idx) => !usedAdded.has(idx));
  return {
    added,
    removed,
    modified,
    hasChanges: added.length > 0 || removed.length > 0 || modified.length > 0,
  };
}
