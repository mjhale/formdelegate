import assert from 'node:assert/strict';
import { afterEach, it } from 'node:test';
import { aiInstructions, formOpeningTag } from './connectionInstructions';

const previousOrigin = process.env.NEXT_PUBLIC_FORM_ORIGIN;

afterEach(() => {
  if (previousOrigin === undefined) delete process.env.NEXT_PUBLIC_FORM_ORIGIN;
  else process.env.NEXT_PUBLIC_FORM_ORIGIN = previousOrigin;
});

it('targets the same configured public URL as the HTML snippet', () => {
  process.env.NEXT_PUBLIC_FORM_ORIGIN = 'https://forms.example.test/';
  const form = { id: 'a/b?c', name: 'Garden consultations' };
  const url = 'https://forms.example.test/f/a%2Fb%3Fc';
  assert.equal(formOpeningTag(form.id), `<form action="${url}" method="POST">`);
  const prompt = aiInstructions(form);
  assert.ok(prompt.includes('"Garden consultations"'));
  assert.ok(prompt.includes(`POST to ${url}`));
  assert.match(prompt, /design and validation/);
  assert.match(prompt, /every field a name/);
  assert.match(prompt, /success only after acceptance/);
  assert.match(prompt, /without submitting or publishing/);
});

it('quotes the form name and includes no other account or submission data', () => {
  delete process.env.NEXT_PUBLIC_FORM_ORIGIN;
  const form = {
    id: 'form-id',
    name: 'Book a "visit"\nGarden',
    user: 'private@example.test',
    token: 'private-token',
    submissions: ['unpublished response'],
  };
  const text = aiInstructions(form);
  assert.ok(text.includes(JSON.stringify(form.name)));
  assert.ok(text.includes('https://www.formdelegate.com/f/form-id'));
  assert.doesNotMatch(text, /private|unpublished/);
});
