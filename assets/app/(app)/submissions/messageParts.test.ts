import assert from 'node:assert/strict';
import { it } from 'node:test';
import { messageParts } from './messageParts';

it('keeps all original fields but omits duplicate preview text', () => {
  const data = {
    name: 'Ada',
    email: 'ada@example.org',
    message: 'Line one\nLine two',
    body: 'Other text',
    topic: 'Pricing',
  };
  const parts = messageParts({ sender: 'Ada', body: '  ', data });
  assert.equal(parts.sender, 'Ada');
  assert.equal(parts.email, data.email);
  assert.equal(parts.body, data.message);
  assert.deepEqual(parts.extra, [
    ['body', data.body],
    ['topic', 'Pricing'],
  ]);
  assert.deepEqual(parts.fields, Object.entries(data));
});

it('falls back to email or Anonymous and flattens single and multiple uploads', () => {
  const file = {
    field_name: 'docs',
    file_name: 'a.pdf',
    url: '/a',
    file_size: 30,
  };
  const data = { photo: file, docs: [file, { ...file, file_name: 'b.pdf' }] };
  const parts = messageParts({ data });
  assert.equal(parts.sender, 'Anonymous');
  assert.deepEqual(parts.files, [file, ...data.docs]);
  assert.deepEqual(parts.fields, []);
  assert.equal(
    messageParts({ sender: 'ada@example.org' }).email,
    'ada@example.org'
  );
  assert.equal(
    messageParts({ data: { email: 'ada@example.org' } }).sender,
    'ada@example.org'
  );
});
