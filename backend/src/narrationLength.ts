export function cleanNarration(text: string) {
  return text.replace(/\r\n?/g, "\n").normalize("NFC").trim();
}

const equivalentExpressions = [
  ["por eso", "por ese motivo", "por esa razón"],
  ["a pesar de eso", "pese a eso"],
  ["poco a poco", "gradualmente"],
  ["a menudo", "con frecuencia"],
  ["quizá", "quizás", "tal vez"],
  ["de pronto", "de repente"],
  ["el paso del tiempo", "el transcurso del tiempo"],
];

export function adjustSpanishLength(sentences: string[], target: number) {
  const length = sentences.join(" ").length;
  if (Math.abs(length - target) > 7) return;
  for (const [index, sentence] of sentences.entries()) {
    for (const expressions of equivalentExpressions) {
      for (const expression of expressions) {
        const match = new RegExp(`(?<![\\p{L}\\p{M}])${expression}(?![\\p{L}\\p{M}])`, "iu").exec(sentence);
        if (!match) continue;
        const replacement = expressions.find((part) => part.length - expression.length === target - length);
        if (!replacement) continue;
        const phrase = match[0][0] === match[0][0].toUpperCase()
          ? replacement[0].toUpperCase() + replacement.slice(1)
          : replacement;
        const adjusted = sentences.slice();
        adjusted[index] = sentence.slice(0, match.index) + phrase + sentence.slice(match.index + match[0].length);
        return adjusted;
      }
    }
  }
}

export function narrationRevision(text: string, target: number, language: "es" | "en") {
  const sentences = Array.from(new Intl.Segmenter(language, { granularity: "sentence" }).segment(text),
    ({ segment }) => segment.trim()).filter(Boolean);
  let prefix = "";
  let split = 0;
  if (target >= 300 && target - text.length <= 500) {
    for (const sentence of sentences.slice(0, -1)) {
      const next = prefix ? `${prefix} ${sentence}` : sentence;
      if (next.length > target - 480 || split >= sentences.length - 5) break;
      prefix = next;
      split++;
    }
  }
  const remainder = sentences.slice(split);
  const groups = Math.min(8, remainder.length);
  const units = Array.from({ length: groups }, (_, index) => {
    const start = Math.round(index * remainder.length / groups);
    const end = Math.round((index + 1) * remainder.length / groups);
    return remainder.slice(start, end).join(" ");
  });
  return {
    prefix: sentences.slice(0, split),
    sentences: units,
    text: remainder.join(" "),
    target: target - (prefix ? prefix.length + 1 : 0),
  };
}

// Each section is one idea, with interchangeable phrasings. Track reachable
// lengths so an exact match can be assembled without cutting words or padding.
export function selectNarration(groups: string[][], target: number): { parts: string[]; length: number } | undefined {
  let prefixes = new Map<number, string[]>([[0, []]]);
  for (const variants of groups) {
    const next = new Map<number, string[]>();
    for (const variant of variants) {
      if (/[\r\n]/.test(variant)) continue;
      const text = cleanNarration(variant);
      for (const [length, parts] of prefixes) {
        const total = length + Number(parts.length > 0) + text.length;
        if (!next.has(total)) next.set(total, [...parts, text]);
      }
    }
    prefixes = next;
  }

  let best: { parts: string[]; length: number } | undefined;
  for (const [length, parts] of prefixes) {
    if (!best || Math.abs(length - target) < Math.abs(best.length - target)) best = { parts, length };
  }
  return best;
}
