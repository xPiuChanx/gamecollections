export const LOAN_TYPES = ["geliehen", "verliehen"] as const;
export type LoanType = (typeof LOAN_TYPES)[number];

const TYPE_PREFIX = "__spielregal_loan_type:";
const PERSON_PREFIX = "__spielregal_loan_person:";

export function loanInfo(tags: readonly string[]): { type: LoanType | null; person: string } {
  const rawType = tags.find((tag) => tag.startsWith(TYPE_PREFIX))?.slice(TYPE_PREFIX.length);
  const rawPerson = tags.find((tag) => tag.startsWith(PERSON_PREFIX))?.slice(PERSON_PREFIX.length);
  return {
    type: LOAN_TYPES.find((type) => type === rawType) ?? null,
    person: rawPerson ? decodePerson(rawPerson) : "",
  };
}

export function withLoanInfo<T extends { tags: string[] }>(input: T, type: LoanType | null, person: string): T {
  const tags = input.tags.filter((tag) => !tag.startsWith(TYPE_PREFIX) && !tag.startsWith(PERSON_PREFIX));
  if (type) {
    tags.push(`${TYPE_PREFIX}${type}`);
    const cleanPerson = person.trim();
    if (cleanPerson) tags.push(`${PERSON_PREFIX}${encodeURIComponent(cleanPerson)}`);
  }
  return { ...input, tags };
}

export function isLoanMetadata(tag: string): boolean {
  return tag.startsWith(TYPE_PREFIX) || tag.startsWith(PERSON_PREFIX);
}

function decodePerson(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}
