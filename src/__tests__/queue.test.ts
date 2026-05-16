import { describe, it, expect } from 'vitest';
import { normalizePost } from '../queue.js';

// normalizePost(post: any, subredditName: string): RawQueueItem | null
//
// Returns null when the post is missing required fields or has no reports.
// Otherwise normalizes field names (camelCase vs snake_case) and returns RawQueueItem.

describe('normalizePost — null cases', () => {
  it('null post → null', () => {
    expect(normalizePost(null, 'test')).toBeNull();
  });

  it('undefined post → null', () => {
    expect(normalizePost(undefined, 'test')).toBeNull();
  });

  it('post missing id → null', () => {
    expect(normalizePost({ title: 'foo', userReportReasons: ['spam'] }, 'test')).toBeNull();
  });

  it('post with empty id string → null (falsy)', () => {
    expect(normalizePost({ id: '', userReportReasons: ['spam'] }, 'test')).toBeNull();
  });

  it('post with no reports (both arrays empty) → null (automod-filtered, not user-reported)', () => {
    expect(normalizePost({ id: 'abc', title: 'hello', userReportReasons: [], modReportReasons: [] }, 'test')).toBeNull();
  });

  it('post with no report fields at all → null', () => {
    expect(normalizePost({ id: 'abc', title: 'hello' }, 'test')).toBeNull();
  });
});

describe('normalizePost — userReportReasons (camelCase SDK field)', () => {
  it('string array is extracted directly', () => {
    const result = normalizePost(
      {
        id: 't3_abc',
        title: 'My post',
        permalink: '/r/test/comments/abc/my_post',
        authorName: 'alice',
        userReportReasons: ['harassment', 'spam'],
        modReportReasons: [],
        createdAt: new Date(1_700_000_000_000),
      },
      'test',
    );
    expect(result).not.toBeNull();
    expect(result!.userReportReasons).toEqual(['harassment', 'spam']);
    expect(result!.modReportReasons).toEqual([]);
  });

  it('non-string values in userReportReasons are coerced to strings and empty strings dropped', () => {
    const result = normalizePost(
      {
        id: 'abc',
        userReportReasons: [42, null, '', 'real reason'],
        modReportReasons: ['mod note'],
      },
      'test',
    );
    // null and empty string are filtered; 42 becomes '42'
    expect(result!.userReportReasons).toEqual(['42', 'real reason']);
  });
});

describe('normalizePost — mod_reports (snake_case Reddit API tuples)', () => {
  it('mod_reports as [reason, count] tuples → first element extracted', () => {
    const result = normalizePost(
      {
        id: 'abc',
        mod_reports: [['spam', 1], ['harassment', 2]],
        user_reports: [],
      },
      'test',
    );
    expect(result).not.toBeNull();
    expect(result!.modReportReasons).toEqual(['spam', 'harassment']);
  });

  it('mod_reports as plain strings (not tuples) → extracted as-is', () => {
    const result = normalizePost(
      {
        id: 'abc',
        mod_reports: ['misinformation'],
        user_reports: [],
      },
      'test',
    );
    expect(result!.modReportReasons).toEqual(['misinformation']);
  });

  it('user_reports as tuples → first element extracted into userReportReasons', () => {
    const result = normalizePost(
      {
        id: 'abc',
        user_reports: [['This is spam', 3], ['Off-topic', 1]],
        mod_reports: [],
      },
      'test',
    );
    expect(result!.userReportReasons).toEqual(['This is spam', 'Off-topic']);
  });

  it('camelCase fields take precedence over snake_case when both are present', () => {
    const result = normalizePost(
      {
        id: 'abc',
        // camelCase (Devvit SDK) — these should be preferred via ?? operator
        modReportReasons: ['from-sdk'],
        // snake_case (raw Reddit API) — only used as fallback
        mod_reports: [['from-raw-api', 1]],
        userReportReasons: ['user-sdk'],
      },
      'test',
    );
    expect(result!.modReportReasons).toEqual(['from-sdk']);
    expect(result!.userReportReasons).toEqual(['user-sdk']);
  });
});

describe('normalizePost — permalink normalization', () => {
  it('permalink with leading slash → prefixed with https://reddit.com', () => {
    const result = normalizePost(
      {
        id: 'abc',
        permalink: '/r/test/comments/abc/my_post/',
        modReportReasons: ['spam'],
      },
      'test',
    );
    expect(result!.permalink).toBe('https://reddit.com/r/test/comments/abc/my_post/');
  });

  it('no permalink but url present → url used as-is', () => {
    const result = normalizePost(
      {
        id: 'abc',
        url: 'https://example.com/external',
        modReportReasons: ['spam'],
      },
      'test',
    );
    expect(result!.permalink).toBe('https://example.com/external');
  });

  it('no permalink and no url → fallback to subreddit URL', () => {
    const result = normalizePost(
      { id: 'abc', modReportReasons: ['spam'] },
      'mysubreddit',
    );
    expect(result!.permalink).toBe('https://reddit.com/r/mysubreddit');
  });
});

describe('normalizePost — createdAt normalization', () => {
  it('createdAt as Date object → converted to milliseconds via getTime()', () => {
    const date = new Date(1_700_000_000_000);
    const result = normalizePost(
      { id: 'abc', modReportReasons: ['spam'], createdAt: date },
      'test',
    );
    expect(result!.createdAt).toBe(1_700_000_000_000);
  });

  it('createdAt as Unix seconds number → multiplied by 1000', () => {
    const result = normalizePost(
      { id: 'abc', modReportReasons: ['spam'], createdAt: 1_700_000_000 },
      'test',
    );
    expect(result!.createdAt).toBe(1_700_000_000_000);
  });

  it('createdAt absent → falls back to approximately now', () => {
    const before = Date.now();
    const result = normalizePost(
      { id: 'abc', modReportReasons: ['spam'] },
      'test',
    );
    const after = Date.now();
    expect(result!.createdAt).toBeGreaterThanOrEqual(before);
    expect(result!.createdAt).toBeLessThanOrEqual(after);
  });
});

describe('normalizePost — author and postId', () => {
  it('authorName field (Devvit SDK) is used for author', () => {
    const result = normalizePost(
      { id: 'abc', authorName: 'alice', modReportReasons: ['spam'] },
      'test',
    );
    expect(result!.author).toBe('alice');
  });

  it('author field (raw Reddit API) is used when authorName absent', () => {
    const result = normalizePost(
      { id: 'abc', author: 'bob', modReportReasons: ['spam'] },
      'test',
    );
    expect(result!.author).toBe('bob');
  });

  it('neither author field present → defaults to "unknown"', () => {
    const result = normalizePost(
      { id: 'abc', modReportReasons: ['spam'] },
      'test',
    );
    expect(result!.author).toBe('unknown');
  });

  it('postId is stringified from post.id', () => {
    const result = normalizePost(
      { id: 12345, modReportReasons: ['spam'] },
      'test',
    );
    expect(result!.postId).toBe('12345');
  });

  it('title falls back to "Untitled" when absent', () => {
    const result = normalizePost(
      { id: 'abc', modReportReasons: ['spam'] },
      'test',
    );
    expect(result!.title).toBe('Untitled');
  });

  it('subredditName in output matches the argument passed in', () => {
    const result = normalizePost(
      { id: 'abc', modReportReasons: ['spam'] },
      'mysubreddit',
    );
    expect(result!.subredditName).toBe('mysubreddit');
  });
});
