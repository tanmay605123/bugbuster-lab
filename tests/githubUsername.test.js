import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GITHUB_USERNAME_REGEX,
  parseAndValidateGitHubUsername,
} from '../backend/src/utils/githubUsername.js';

test('parseAndValidateGitHubUsername accepts plain usernames, @handles, and github.com URLs', () => {
  assert.deepEqual(parseAndValidateGitHubUsername('torvalds'), {
    valid: true,
    username: 'torvalds',
  });
  assert.deepEqual(parseAndValidateGitHubUsername('@Gaearon'), {
    valid: true,
    username: 'gaearon',
  });
  assert.deepEqual(parseAndValidateGitHubUsername('https://github.com/sindresorhus/'), {
    valid: true,
    username: 'sindresorhus',
  });
  assert.deepEqual(parseAndValidateGitHubUsername('github.com/octocat?tab=repositories'), {
    valid: true,
    username: 'octocat',
  });
  assert.deepEqual(parseAndValidateGitHubUsername('a-1'), {
    valid: true,
    username: 'a-1',
  });
});

test('parseAndValidateGitHubUsername enforces GitHub username regex rules strictly', () => {
  const invalidInputs = [
    '',
    '   ',
    '-leading-hyphen',
    'trailing-hyphen-',
    'double--hyphen',
    'has spaces',
    'user_underscore',
    'a'.repeat(40),
    'https://gitlab.com/someone',
    'https://github.com/settings',
    'https://github.com/',
  ];

  for (const input of invalidInputs) {
    const res = parseAndValidateGitHubUsername(input);
    assert.equal(res.valid, false, `Expected "${input}" to be rejected`);
  }

  assert.equal(GITHUB_USERNAME_REGEX.test('valid-user-123'), true);
  assert.equal(GITHUB_USERNAME_REGEX.test('bad--user'), false);
});
