import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildSubmissionApiSearchParams,
  clearSubmissionFormFilters,
  paginateSubmissionParams,
  parseSubmissionFormIds,
  parseSubmissionView,
  searchSubmissionParams,
  setFailedDeliveryFilter,
  setSubmissionFormFilters,
  setSubmissionView,
  submissionsHref,
} from './filterParams';

describe('submission filter parameters', () => {
  it('parses scalar and repeated form values in URL order', () => {
    assert.deepEqual(parseSubmissionFormIds({ 'form[]': 'first' }), ['first']);
    assert.deepEqual(
      parseSubmissionFormIds({ 'form[]': ['second', 'first'] }),
      ['second', 'first']
    );
  });

  it('deduplicates values without dropping malformed empty values', () => {
    assert.deepEqual(
      parseSubmissionFormIds({ 'form[]': ['first', '', 'first'] }),
      ['first', '']
    );
    assert.deepEqual(parseSubmissionFormIds(), []);
  });

  it('serializes API parameters with repeated form keys in order', () => {
    const params = buildSubmissionApiSearchParams({
      page: 3,
      query: 'sender@example.com',
      formIds: ['second', 'first'],
    });

    assert.equal(
      params.toString(),
      'view=inbox&page=3&query=sender%40example.com&form%5B%5D=second&form%5B%5D=first'
    );
  });

  it('reads the view from the address, including the old review address', () => {
    assert.equal(parseSubmissionView(), 'inbox');
    assert.equal(parseSubmissionView({ view: 'spam' }), 'spam');
    assert.equal(parseSubmissionView({ view: 'review' }), 'review');
    assert.equal(parseSubmissionView({ review: 'true' }), 'review');
    assert.equal(parseSubmissionView({ view: 'everything' }), 'inbox');
  });

  it('keeps the view through filters, search and pagination', () => {
    const params = setSubmissionView(new URLSearchParams('page=3'), 'spam');
    const search = searchSubmissionParams(
      setSubmissionFormFilters(params, ['one']),
      'test'
    );
    assert.equal(
      paginateSubmissionParams(search, 2).toString(),
      'view=spam&form%5B%5D=one&query=test&page=2'
    );
  });

  it('gives Inbox the address without a view', () => {
    const params = setSubmissionView(
      new URLSearchParams('review=true&view=spam&query=test&page=2'),
      'inbox'
    );
    assert.equal(submissionsHref(params), '/submissions?query=test');
    assert.equal(submissionsHref(new URLSearchParams()), '/submissions');
  });

  it('combines failed deliveries with search, forms and paging only in the inbox', () => {
    const current = new URLSearchParams('page=4&query=test&form[]=one');
    const filtered = setFailedDeliveryFilter(current, true);
    assert.equal(
      filtered.toString(),
      'query=test&form%5B%5D=one&delivery=failed'
    );
    const changed = searchSubmissionParams(
      setSubmissionFormFilters(filtered, ['two', 'three']),
      'needle'
    );
    const paged = paginateSubmissionParams(changed, 2);
    assert.equal(paged.get('delivery'), 'failed');
    assert.equal(paged.get('page'), '2');
    paged.set('teamId', 'alert-team');
    for (const other of [
      setFailedDeliveryFilter(paged, false),
      setSubmissionView(paged, 'review'),
      setSubmissionView(paged, 'spam'),
    ]) {
      assert.equal(other.has('delivery'), false);
      assert.equal(other.has('teamId'), false);
      assert.equal(other.has('page'), false);
      assert.equal(other.get('query'), 'needle');
      assert.deepEqual(other.getAll('form[]'), ['two', 'three']);
    }
  });

  it('forwards only the supported Inbox delivery filter to list and export', () => {
    const filters = {
      page: 2,
      query: 'needle',
      formIds: ['one'],
      delivery: 'failed',
    };
    assert.equal(
      buildSubmissionApiSearchParams(filters).toString(),
      'view=inbox&page=2&delivery=failed&query=needle&form%5B%5D=one'
    );
    for (const view of ['review', 'spam'] as const) {
      assert.equal(
        buildSubmissionApiSearchParams({ ...filters, view }).has('delivery'),
        false
      );
    }
    assert.equal(
      buildSubmissionApiSearchParams({ ...filters, delivery: 'other' }).has(
        'delivery'
      ),
      false
    );
  });

  it('preserves filters when searching and resets pagination', () => {
    const current = new URLSearchParams(
      'page=4&query=old&form%5B%5D=first&form%5B%5D=second'
    );
    const params = searchSubmissionParams(current, 'new');

    assert.equal(params.get('page'), null);
    assert.equal(params.get('query'), 'new');
    assert.deepEqual(params.getAll('form[]'), ['first', 'second']);
  });

  it('preserves query and filters when paginating', () => {
    const current = new URLSearchParams(
      'query=needle&form%5B%5D=first&form%5B%5D=second'
    );
    const params = paginateSubmissionParams(current, 2);

    assert.equal(params.get('page'), '2');
    assert.equal(params.get('query'), 'needle');
    assert.deepEqual(params.getAll('form[]'), ['first', 'second']);
  });

  it('clears every form filter and page while preserving search', () => {
    const current = new URLSearchParams(
      'page=2&query=needle&form%5B%5D=first&form%5B%5D=second'
    );
    const params = clearSubmissionFormFilters(current);

    assert.equal(params.get('page'), null);
    assert.equal(params.get('query'), 'needle');
    assert.deepEqual(params.getAll('form[]'), []);
  });

  it('replaces form filters, removes duplicates, and resets pagination', () => {
    const current = new URLSearchParams('page=2&query=needle&form%5B%5D=first');
    const params = setSubmissionFormFilters(current, [
      'second',
      'third',
      'second',
    ]);

    assert.equal(params.get('page'), null);
    assert.equal(params.get('query'), 'needle');
    assert.deepEqual(params.getAll('form[]'), ['second', 'third']);
  });
});
