import { randomUUID } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';

export async function signIn(
  context: BrowserContext,
  url: string,
  token = `e2e-token-member-${randomUUID()}`
) {
  await context.addCookies([
    { name: 'access_token', value: token, url },
    { name: 'user_id', value: '202', url },
    { name: 'current_team_id', value: 'team-e2e', url },
  ]);
  return token;
}
