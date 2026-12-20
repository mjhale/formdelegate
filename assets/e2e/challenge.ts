import type { Route } from '@playwright/test';

// Exercise the real React wrapper, including its script error and retry paths.
// The local fixture accepts only the test response.
const challenge = `
  window.hcaptcha = {
    render(node, options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Complete test challenge';
      button.onclick = () => options.callback();
      node.append(button);
      return 'test-id';
    },
    reset() {}, remove() {},
    getResponse: () => 'test-challenge', getRespKey: () => 'fixture'
  };
  window[new URL(document.currentScript.src).searchParams.get('onload')]();
`;

export function mockChallenge(route: Route) {
  return route.fulfill({
    contentType: 'application/javascript',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: challenge,
  });
}
