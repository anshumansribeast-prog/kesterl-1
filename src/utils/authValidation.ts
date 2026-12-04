export interface RegistrationValidationResult {
  valid: boolean;
  error?: string;
  name?: string;
  email?: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const clean = normalizeEmail(email);
  return clean.length >= 5 && clean.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function validateRegistrationInput(
  name: string,
  email: string,
  password: string,
): RegistrationValidationResult {
  const cleanName = name.trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    return { valid: false, error: 'Please enter a name between 2 and 80 characters.' };
  }
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  return { valid: true, name: cleanName, email: cleanEmail };
}

export function validatePasswordInput(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Passcode must be between 8 and 128 characters.';
  }
  return null;
}
