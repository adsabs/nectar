import { Response } from '@playwright/test';

export const landedUrl = (response: Response | null): URL => {
  if (response === null) {
    throw new Error('navigation produced no response');
  }
  return new URL(response.url());
};
