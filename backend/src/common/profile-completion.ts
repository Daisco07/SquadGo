/**
 * Single source of truth for SquadGo profile completion.
 * Used by registration, profile edits and role changes.
 */
export type ProfileCompletionFields = {
  role: 'PLAYER' | 'LANDLORD' | 'ADMIN';
  name: string | null | undefined;
  city: string | null | undefined;
  district: string | null | undefined;
  sports: readonly string[] | null | undefined;
  level: string | null | undefined;
};

const present = (value: string | null | undefined): boolean =>
  Boolean(value?.trim());

export function isProfileComplete(
  fields: ProfileCompletionFields,
): boolean {
  if (fields.role === 'ADMIN') return true;

  if (!present(fields.name) || !present(fields.city)) {
    return false;
  }

  if (fields.role === 'LANDLORD') {
    return true;
  }

  return (
    present(fields.district) &&
    present(fields.level) &&
    Boolean(fields.sports?.some(present))
  );
}

/**
 * Keep the original completion time while requirements remain met.
 * Invalidate it when the current profile becomes incomplete.
 */
export function completionTimestamp(
  previous: Date | null | undefined,
  complete: boolean,
  now: Date = new Date(),
): Date | null {
  return complete ? previous ?? now : null;
}
