import assert from 'node:assert/strict';
import test from 'node:test';

import {
  extractBilibiliTarget,
  normalizeBilibiliReply,
} from '../src/adapters/bilibili.mjs';
import { extractRedditTarget, normalizeRedditComment } from '../src/adapters/reddit.mjs';
import { extractWeiboTarget, normalizeWeiboComment } from '../src/adapters/weibo.mjs';

test('bilibili target extraction works for BV URL', () => {
  const target = extractBilibiliTarget('https://www.bilibili.com/video/BV1xx411c7mD');
  assert.equal(target?.kind, 'video');
  assert.equal(target?.idType, 'bvid');
  assert.equal(target?.id, 'BV1xx411c7mD');
});

test('reddit target extraction works for comment URL', () => {
  const target = extractRedditTarget('https://www.reddit.com/r/news/comments/abc123/title');
  assert.equal(target?.kind, 'post');
  assert.equal(target?.id, 'abc123');
  assert.equal(target?.subreddit, 'news');
});

test('weibo target extraction works for detail URL', () => {
  const target = extractWeiboTarget('https://m.weibo.cn/detail/1234567890123');
  assert.equal(target?.kind, 'post');
  assert.equal(target?.id, '1234567890123');
});

test('bilibili comment normalization keeps user/text/likes/createdAt/replies', () => {
  const fixture = {
    member: { uname: 'Alice', mid: '1001' },
    content: { message: '<p>Hello <b>world</b></p>' },
    like: 12,
    rcount: 1,
    ctime: 1700000000,
    rpid: 'r1',
    replies: [
      {
        member: { uname: 'Bob', mid: 1002 },
        content: { message: 'Nice!<br>Reply' },
        like: 3,
        rcount: 0,
        ctime: 1700000010,
        rpid: 'r2',
      },
    ],
  };

  const normalized = normalizeBilibiliReply(fixture, 0);
  assert.equal(normalized.user, 'Alice');
  assert.equal(normalized.uid, '1001');
  assert.equal(normalized.text, 'Hello world');
  assert.equal(normalized.likes, 12);
  assert.equal(normalized.createdAt, new Date(1700000000 * 1000).toISOString());
  assert.equal(normalized.rpid, 'r1');
  assert.equal(Array.isArray(normalized.replies), true);
  assert.equal(normalized.replies.length, 1);
  assert.equal(normalized.replies[0].user, 'Bob');
});

test('reddit comment normalization keeps user/text/likes/createdAt/replies', () => {
  const fixture = {
    author: 'user-1',
    author_fullname: 't2_aaa',
    body: 'Great post!',
    score: 22,
    created_utc: 1700000000,
    id: 'c1',
    replies: {
      data: {
        children: [
          {
            kind: 't1',
            data: {
              author: 'user-2',
              author_fullname: 't2_bbb',
              body: 'Thank you!',
              score: 5,
              created_utc: 1700000020,
              id: 'c2',
              replies: { data: { children: [] } },
            },
          },
        ],
      },
    },
  };

  const normalized = normalizeRedditComment(fixture, 0);
  assert.equal(normalized.user, 'user-1');
  assert.equal(normalized.uid, 't2_aaa');
  assert.equal(normalized.text, 'Great post!');
  assert.equal(normalized.likes, 22);
  assert.equal(normalized.createdAt, new Date(1700000000 * 1000).toISOString());
  assert.equal(normalized.rpid, 'c1');
  assert.equal(Array.isArray(normalized.replies), true);
  assert.equal(normalized.replies.length, 1);
  assert.equal(normalized.replies[0].user, 'user-2');
});

test('weibo comment normalization keeps user/text/likes/createdAt/replies', () => {
  const fixture = {
    user: { screen_name: 'WeiboUser', id: 1003 },
    text: '第一条评论',
    like_count: 9,
    total_number: 1,
    id: 'w1',
    created_at: 1700000000000,
    reply_comments: [
      {
        user: { screen_name: 'WeiboReply', id: 1004 },
        text: '回复测试',
        attitudes_count: 2,
        total_number: 0,
        id: 'w2',
        created_at: 1700000010000,
      },
    ],
  };

  const normalized = normalizeWeiboComment(fixture, 0);
  assert.equal(normalized.user, 'WeiboUser');
  assert.equal(normalized.uid, '1003');
  assert.equal(normalized.text, '第一条评论');
  assert.equal(normalized.likes, 9);
  assert.equal(normalized.createdAt, new Date(1700000000000).toISOString());
  assert.equal(normalized.rpid, 'w1');
  assert.equal(Array.isArray(normalized.replies), true);
  assert.equal(normalized.replies.length, 1);
  assert.equal(normalized.replies[0].user, 'WeiboReply');
});
