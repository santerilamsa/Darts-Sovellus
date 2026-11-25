/** @file Validates registration fields before authentication requests. Code provenance requires author verification. */

// [A] Rekisteröitymislomakkeen validointi. Puhdas funktio ilman Firebasea,
// joten sen voi testata yksikkötestillä ilman verkkoyhteyttä.

export type RegistrationError =
  | 'missing_fields'
  | 'invalid_email'
  | 'weak_password'
  | 'password_mismatch';

export interface RegistrationFields {
  firstName: string;
  lastName: string;
  nickname: string;
  email: string;
  password: string;
  passwordConfirm: string;
}

export const MIN_PASSWORD_LENGTH = 8;

// Yksinkertainen sähköpostitarkistus: jotain@jotain.jotain ilman välilyöntejä.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Palauttaa virhekoodin, tai null jos kaikki kentät ovat kunnossa.
 * Virhekoodit muutetaan käyttäjälle näytettäviksi teksteiksi AuthView:ssä.
  @remarks Code provenance requires author verification. */
export function validateRegistration(fields: RegistrationFields): RegistrationError | null {
  if (
    !fields.firstName.trim() ||
    !fields.lastName.trim() ||
    !fields.nickname.trim() ||
    !fields.email.trim() ||
    !fields.password
  ) {
    return 'missing_fields';
  }
  if (!EMAIL_PATTERN.test(fields.email.trim())) {
    return 'invalid_email';
  }
  if (fields.password.length < MIN_PASSWORD_LENGTH) {
    return 'weak_password';
  }
  if (fields.password !== fields.passwordConfirm) {
    return 'password_mismatch';
  }
  return null;
}