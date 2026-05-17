import { normalizeAndValidateUrl } from '../core/security.mjs';
import { sanitizeText } from '../utils/text.mjs';
import { TASK_COMMENTS, TASK_CREATOR, TASK_DETAIL, TASK_SEARCH } from './task-types.mjs';

const MOCK_COLLECTED_AT = '2026-05-17T00:00:00.000Z';

export const MOCK_PLATFORM_IDS = Object.freeze(['reddit', 'weibo', 'zhihu', 'tieba']);

const MOCK_PLATFORM_CONFIGS = Object.freeze({
  reddit: {
    id: 'reddit',
    name: 'Reddit',
    displayName: 'Reddit',
    baseUrl: 'https://www.reddit.com/r/opencrawler/comments/mock001',
    hostnames: ['reddit.com', 'www.reddit.com', 'old.reddit.com', 'redd.it'],
    suffixes: ['.reddit.com'],
    creatorName: 'OpenCrawler Mock Redditor',
    creatorUrl: 'https://www.reddit.com/user/opencrawler_mock',
    publicMode: true,
    nestedComments: true,
  },
  weibo: {
    id: 'weibo',
    name: 'Weibo',
    displayName: 'Weibo',
    baseUrl: 'https://m.weibo.cn/detail/mock001',
    hostnames: ['weibo.com', 'www.weibo.com', 'm.weibo.cn', 'weibo.cn'],
    suffixes: ['.weibo.cn'],
    creatorName: 'OpenCrawler Mock Weibo',
    creatorUrl: 'https://m.weibo.cn/u/mock-weibo',
    publicMode: true,
    nestedComments: true,
  },
  zhihu: {
    id: 'zhihu',
    name: 'Zhihu',
    displayName: 'Zhihu / 知乎',
    baseUrl: 'https://www.zhihu.com/question/mock001/answer/mock001',
    hostnames: ['zhihu.com', 'www.zhihu.com', 'zhuanlan.zhihu.com'],
    suffixes: ['.zhihu.com'],
    creatorName: 'OpenCrawler Mock Zhihu Author',
    creatorUrl: 'https://www.zhihu.com/people/opencrawler-mock',
    publicMode: false,
    nestedComments: true,
  },
  tieba: {
    id: 'tieba',
    name: 'Tieba',
    displayName: 'Tieba / 百度贴吧',
    baseUrl: 'https://tieba.baidu.com/p/mock001',
    hostnames: ['tieba.baidu.com', 'www.tieba.baidu.com'],
    suffixes: ['.tieba.baidu.com'],
    creatorName: 'OpenCrawler Mock Tieba User',
    creatorUrl: 'https://tieba.baidu.com/home/main?id=mock-tieba',
    publicMode: false,
    nestedComments: true,
  },
});

export function getMockPlatformConfig(platform) {
  const id = typeof platform === 'string' ? platform.trim().toLowerCase() : '';
  return MOCK_PLATFORM_CONFIGS[id] || null;
}

export function getMockPlatformMetadata(platform) {
  const config = getMockPlatformConfig(platform);
  const id = config?.id || String(platform || '').trim().toLowerCase();
  const label = config?.displayName || id || 'Mock platform';
  return {
    platform: id,
    mode: 'mock',
    mock: true,
    mock_selectable: true,
    selectable_for_real: false,
    real_mode_available: false,
    real_mode_enabled: false,
    official_api_planned: true,
    requires_credentials: false,
    safety_note: `${label} is currently mock-only for platform task flows. Real official API mode is planned but not enabled.`,
  };
}

export function createMockPlatformCapabilities(platform) {
  const config = getMockPlatformConfig(platform) || {};
  return {
    search: true,
    detail: true,
    creator: true,
    comments: true,
    nestedComments: config.nestedComments !== false,
    feed: false,
    sitemap: false,
    genericWeb: false,
    mock: true,
    publicMode: config.publicMode === true,
    officialApiPlanned: true,
    realModeAvailable: false,
    realModeEnabled: false,
    requiresCredentials: false,
  };
}

export function createMockPlatformSafetyStatus(platform) {
  const config = getMockPlatformConfig(platform) || {};
  return {
    publicWebOnly: true,
    noLogin: true,
    noCookies: true,
    noCaptchaBypass: true,
    noProxyRotation: true,
    noPrivateNetworkAccess: true,
    notes: [
      `${config.displayName || platform} mock task flow uses synthetic local data only.`,
      'Real platform API mode is planned but disabled.',
    ],
  };
}

export function isMockPlatformHost(platform, hostname) {
  const config = getMockPlatformConfig(platform);
  if (!config || typeof hostname !== 'string') {
    return false;
  }
  const host = hostname.toLowerCase();
  return (
    config.hostnames.includes(host) ||
    config.suffixes.some((suffix) => host.endsWith(suffix))
  );
}

export function createMockPlatformMatchUrl(platform) {
  return function matchUrl(rawUrl) {
    try {
      const parsed = new URL(normalizeAndValidateUrl(rawUrl));
      return isMockPlatformHost(platform, parsed.hostname);
    } catch {
      return false;
    }
  };
}

function makeMockPosts(platform) {
  const config = getMockPlatformConfig(platform);
  const metadata = getMockPlatformMetadata(platform);
  return [1, 2, 3].map((index) => ({
    id: `${platform}-mock-post-${index}`,
    platform,
    mode: 'mock',
    source: platform,
    url: `${config.baseUrl}${index === 1 ? '' : `-${index}`}`,
    title: `Mock ${config.displayName} post ${index}: crawler task flow`,
    text: `Synthetic ${config.displayName} public-style post ${index} for safe search, detail, comments, creator, batch, and replay QA.`,
    user: index === 1 ? config.creatorName : `${config.creatorName} ${index}`,
    author: index === 1 ? config.creatorName : `${config.creatorName} ${index}`,
    authorId: `${platform}-mock-author-${index}`,
    createdAt: `2026-05-17T0${index}:00:00.000Z`,
    engagement: {
      likes: 100 - index,
      comments: index + 1,
      shares: index,
    },
    metadata,
  }));
}

function makeMockComments(platform) {
  const metadata = getMockPlatformMetadata(platform);
  const baseUrl = getMockPlatformConfig(platform)?.baseUrl || '';
  return [
    {
      id: `${platform}-mock-comment-1`,
      commentId: `${platform}-mock-comment-1`,
      postId: `${platform}-mock-post-1`,
      platform,
      mode: 'mock',
      source: platform,
      url: baseUrl,
      user: `${platform}-mock-user-a`,
      uid: `${platform}-mock-uid-a`,
      text: `Synthetic ${platform} comment for normalized mock task rendering.`,
      createdAt: '2026-05-17T01:10:00.000Z',
      likes: 12,
      repliesCount: 1,
      replies: [
        {
          id: `${platform}-mock-comment-1-reply-1`,
          commentId: `${platform}-mock-comment-1-reply-1`,
          postId: `${platform}-mock-post-1`,
          platform,
          mode: 'mock',
          source: platform,
          url: baseUrl,
          user: `${platform}-mock-user-reply`,
          uid: `${platform}-mock-uid-reply`,
          text: `Nested synthetic ${platform} reply for mock tree QA.`,
          createdAt: '2026-05-17T01:11:00.000Z',
          likes: 3,
          repliesCount: 0,
          level: 1,
          metadata,
        },
      ],
      metadata,
    },
    {
      id: `${platform}-mock-comment-2`,
      commentId: `${platform}-mock-comment-2`,
      postId: `${platform}-mock-post-1`,
      platform,
      mode: 'mock',
      source: platform,
      url: baseUrl,
      user: `${platform}-mock-user-b`,
      uid: `${platform}-mock-uid-b`,
      text: `Mock-only ${platform} path keeps real API mode disabled.`,
      createdAt: '2026-05-17T01:12:00.000Z',
      likes: 6,
      repliesCount: 0,
      replies: [],
      metadata,
    },
    {
      id: `${platform}-mock-comment-3`,
      commentId: `${platform}-mock-comment-3`,
      postId: `${platform}-mock-post-2`,
      platform,
      mode: 'mock',
      source: platform,
      url: `${baseUrl}-2`,
      user: `${platform}-mock-user-c`,
      uid: `${platform}-mock-uid-c`,
      text: `Second-post ${platform} mock comment for batch limit checks.`,
      createdAt: '2026-05-17T02:12:00.000Z',
      likes: 4,
      repliesCount: 0,
      replies: [],
      metadata,
    },
  ];
}

export function createMockPlatformCrawlResult(platform) {
  const config = getMockPlatformConfig(platform);
  if (!config) {
    return null;
  }
  const posts = makeMockPosts(platform);
  const comments = makeMockComments(platform);
  return {
    ok: true,
    platform,
    mode: 'mock',
    posts: posts.map((post) => ({
      ...post,
      engagement: { ...post.engagement },
      metadata: { ...post.metadata },
    })),
    comments: comments.map((comment) => ({
      ...comment,
      replies: Array.isArray(comment.replies)
        ? comment.replies.map((reply) => ({ ...reply, metadata: { ...reply.metadata } }))
        : [],
      metadata: { ...comment.metadata },
    })),
    creator: {
      id: `${platform}-mock-creator-1`,
      platform,
      source: platform,
      url: config.creatorUrl,
      name: config.creatorName,
      description: `Synthetic ${config.displayName} creator profile for safe mock task QA.`,
      followers: 1000,
      following: 12,
      postsCount: posts.length,
      posts_count: posts.length,
      metadata: getMockPlatformMetadata(platform),
    },
    metadata: {
      ...getMockPlatformMetadata(platform),
      collectedAt: MOCK_COLLECTED_AT,
      postCount: posts.length,
      commentCount: comments.length,
    },
  };
}

function normalizeMockTarget(platform, input = {}) {
  const payload = createMockPlatformCrawlResult(platform);
  const posts = Array.isArray(payload?.posts) ? payload.posts : [];
  const inputUrl = typeof input.url === 'string' ? input.url : '';
  const inputId = typeof input.id === 'string' ? input.id : '';

  if (inputId) {
    const foundById = posts.find((post) => post.id === inputId);
    if (foundById) {
      return foundById;
    }
  }

  if (inputUrl) {
    const lower = inputUrl.toLowerCase();
    const foundByUrl = posts.find((post) => String(post.url || '').toLowerCase() === lower);
    if (foundByUrl) {
      return foundByUrl;
    }
  }

  return posts[0] || null;
}

function mockPostToSearchItem(platform, post = {}) {
  return {
    id: post.id || '',
    platform,
    source: platform,
    url: post.url || '',
    finalUrl: post.url || '',
    title: typeof post.title === 'string' ? post.title : '',
    text: typeof post.text === 'string' ? post.text : '',
    author: typeof post.author === 'string' ? post.author : '',
    authorId: typeof post.authorId === 'string' ? post.authorId : '',
    author_id: typeof post.authorId === 'string' ? post.authorId : '',
    publishedAt: typeof post.createdAt === 'string' ? post.createdAt : '',
    published_at: typeof post.createdAt === 'string' ? post.createdAt : '',
    engagement: post.engagement || {},
    metadata: {
      ...getMockPlatformMetadata(platform),
      ...(post.metadata || {}),
      task: 'search',
      mode: 'mock',
    },
    success: true,
    error: null,
  };
}

function mockPostToContentResult(platform, post = {}) {
  return {
    id: post.id || '',
    source: platform,
    platform,
    kind: 'post',
    url: post.url || '',
    finalUrl: post.url || '',
    title: typeof post.title === 'string' ? post.title : '',
    text: typeof post.text === 'string' ? post.text : '',
    author: typeof post.author === 'string' ? post.author : '',
    authorId: typeof post.authorId === 'string' ? post.authorId : '',
    publishedAt: typeof post.createdAt === 'string' ? post.createdAt : '',
    status: 200,
    statusText: 'mock',
    chars: typeof post.text === 'string' ? post.text.length : 0,
    quality: 1,
    metadata: {
      ...getMockPlatformMetadata(platform),
      ...(post.metadata || {}),
      mode: 'mock',
      source: platform,
      id: post.id,
      engagement: post.engagement || null,
    },
    success: true,
    error: null,
    targetId: post.id || null,
  };
}

function mockCommentToNormalizedComment(platform, comment = {}, depth = 0) {
  const nested = Array.isArray(comment.replies) ? comment.replies : [];
  return {
    source: platform,
    kind: 'comment',
    id: typeof comment.id === 'string' ? comment.id : typeof comment.commentId === 'string' ? comment.commentId : '',
    commentId: typeof comment.commentId === 'string' ? comment.commentId : typeof comment.id === 'string' ? comment.id : '',
    postId: typeof comment.postId === 'string' ? comment.postId : '',
    url: typeof comment.url === 'string' ? comment.url : '',
    text: typeof comment.text === 'string' ? sanitizeText(comment.text) : '',
    user: typeof comment.user === 'string' ? comment.user : '',
    uid: typeof comment.uid === 'string' ? comment.uid : '',
    likes: Number(comment.likes) || 0,
    repliesCount: Number(comment.repliesCount) || 0,
    createdAt: typeof comment.createdAt === 'string' ? comment.createdAt : '',
    rpid: typeof comment.commentId === 'string' ? comment.commentId : typeof comment.id === 'string' ? comment.id : '',
    level: Number.isFinite(Number(comment.level)) ? Number(comment.level) : depth,
    replies: nested.map((reply) => mockCommentToNormalizedComment(platform, reply, depth + 1)),
    metadata: {
      ...getMockPlatformMetadata(platform),
      ...(comment.metadata || {}),
      mode: 'mock',
    },
  };
}

export async function extractMockPlatformSearch(platform, input = {}, context = {}) {
  const payload = createMockPlatformCrawlResult(platform);
  const posts = Array.isArray(payload?.posts) ? payload.posts : [];
  const keyword = typeof input.keyword === 'string' ? input.keyword.trim().toLowerCase() : '';
  const limit = Number.isFinite(Number(input.limit)) ? Math.max(1, Math.min(Number(input.limit), 20)) : 5;
  const matched = keyword
    ? posts.filter((post) => {
        const haystack = `${post.title || ''} ${post.text || ''} ${post.author || ''}`.toLowerCase();
        return haystack.includes(keyword) || keyword === 'ai';
      })
    : posts;

  const items = matched.slice(0, limit).map((post) => mockPostToSearchItem(platform, post));
  return {
    source: platform,
    kind: 'search',
    items,
    total: items.length,
    cursor: null,
    success: true,
    error: null,
    metadata: {
      ...getMockPlatformMetadata(platform),
      ...(context.metadata || {}),
      query: input.keyword || '',
      mode: 'mock',
    },
  };
}

export async function extractMockPlatformDetail(platform, input = {}, context = {}) {
  const target = normalizeMockTarget(platform, input);
  if (!target) {
    return {
      source: platform,
      kind: 'post',
      url: String(input.url || ''),
      finalUrl: String(input.url || ''),
      title: '',
      text: '',
      author: '',
      publishedAt: '',
      status: 404,
      statusText: 'mock-not-found',
      chars: 0,
      quality: 0,
      metadata: {
        ...getMockPlatformMetadata(platform),
        reason: 'no mock target found',
        ...((context && context.metadata) || {}),
      },
      success: false,
      error: `No matching mock ${platform} target found.`,
    };
  }

  return mockPostToContentResult(platform, target);
}

export async function extractMockPlatformComments(platform, input = {}, context = {}) {
  const payload = createMockPlatformCrawlResult(platform);
  const comments = Array.isArray(payload?.comments) ? payload.comments : [];
  const target = normalizeMockTarget(platform, input);
  const targetPostId = target?.id || String(input.id || '');
  const targetUrl = target?.url || String(input.url || '');
  const filtered = comments.filter((comment) => {
    if (!comment || typeof comment !== 'object') {
      return false;
    }
    if (targetPostId && comment.postId === targetPostId) {
      return true;
    }
    if (targetUrl && comment.url === targetUrl) {
      return true;
    }
    return false;
  });
  const normalized = filtered.map((comment) => mockCommentToNormalizedComment(platform, comment, 0));
  return {
    source: platform,
    kind: 'post',
    title: '',
    targetId: {
      id: targetPostId,
    },
    total: normalized.length,
    pagesFetched: 1,
    comments: normalized,
    api: 'mock',
    success: true,
    error: null,
    metadata: {
      ...getMockPlatformMetadata(platform),
      ...(context.metadata || {}),
      mode: 'mock',
    },
  };
}

export async function extractMockPlatformCreator(platform, input = {}, context = {}) {
  const payload = createMockPlatformCrawlResult(platform);
  const profile = payload?.creator || {};
  return {
    source: platform,
    kind: 'creator',
    success: true,
    error: null,
    profile: {
      ...profile,
      metadata: {
        ...getMockPlatformMetadata(platform),
        ...(profile.metadata || {}),
        ...(context.metadata || {}),
        mode: 'mock',
      },
    },
    metadata: {
      ...getMockPlatformMetadata(platform),
      ...(context.metadata || {}),
      mode: 'mock',
    },
  };
}

export function createMockOnlyPlatformAdapter(platform) {
  const config = getMockPlatformConfig(platform);
  if (!config) {
    throw new Error(`Unknown mock platform: ${platform}`);
  }
  return {
    id: config.id,
    name: config.name,
    displayName: config.displayName,
    mode: 'mock',
    supportedTasks: [TASK_SEARCH, TASK_DETAIL, TASK_COMMENTS, TASK_CREATOR],
    safetyStatus: createMockPlatformSafetyStatus(config.id),
    capabilities: createMockPlatformCapabilities(config.id),
    matchUrl: createMockPlatformMatchUrl(config.id),
    search: (input, context = {}) => extractMockPlatformSearch(config.id, input, context),
    detail: (input, context = {}) => extractMockPlatformDetail(config.id, input, context),
    comments: (input, context = {}) => extractMockPlatformComments(config.id, input, context),
    creator: (input, context = {}) => extractMockPlatformCreator(config.id, input, context),
  };
}
