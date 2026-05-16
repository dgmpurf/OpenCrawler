/**
 * @typedef {'search'|'detail'|'creator'|'comments'|'feed'|'sitemap'|'generic_web'} AdapterTask
 */

/**
 * @typedef {'mock'|'public'|'official_api_planned'|'real_disabled'} AdapterMode
 */

/**
 * @typedef {Object} AdapterSafety
 * @property {boolean} [publicWebOnly]
 * @property {boolean} [requiresCredentials]
 * @property {boolean} [loginRequired]
 * @property {boolean} [captchaBypass]
 * @property {boolean} [proxyRotation]
 * @property {boolean} [privateData]
 * @property {string} [status]
 * @property {string[]} [notes]
 */

/**
 * @typedef {Object} AdapterCapabilities
 * @property {boolean} [search]
 * @property {boolean} [detail]
 * @property {boolean} [creator]
 * @property {boolean} [comments]
 * @property {boolean} [nestedComments]
 * @property {boolean} [feed]
 * @property {boolean} [sitemap]
 * @property {boolean} [genericWeb]
 * @property {boolean} [mock]
 * @property {boolean} [publicMode]
 * @property {boolean} [officialApiPlanned]
 * @property {boolean} [realMode]
 * @property {boolean} [requiresCredentials]
 */

/**
 * @typedef {Object} AdapterOutputSchemas
 * @property {string} [content]
 * @property {string} [comments]
 * @property {string[]} [records]
 */

/**
 * @typedef {Object} ContentResult
 * @property {string} source
 * @property {string} kind
 * @property {string} url
 * @property {string} finalUrl
 * @property {string} title
 * @property {string} text
 * @property {string} author
 * @property {string} publishedAt
 * @property {number} status
 * @property {number} chars
 * @property {number} quality
 * @property {object|null} metadata
 * @property {boolean} success
 * @property {string|null} error
 */

/**
 * @typedef {Object} Comment
 * @property {string} user
 * @property {string} uid
 * @property {string} text
 * @property {number} likes
 * @property {number} repliesCount
 * @property {string} createdAt
 * @property {string} rpid
 * @property {number} level
 * @property {Comment[]} replies
 */

/**
 * @typedef {Object} CommentResult
 * @property {string} source
 * @property {string} kind
 * @property {object} targetId
 * @property {string} title
 * @property {number} total
 * @property {number} pagesFetched
 * @property {Comment[]} comments
 * @property {string} api
 * @property {boolean} success
 * @property {string|null} error
 */

/**
 * @typedef {Object} AdapterContext
 * @property {object} [args]
 * @property {object} [catalog]
 * @property {Set<string>|null} [touchedSkeletons]
 */

/**
 * @typedef {Object} CrawlerAdapter
 * @property {string} id
 * @property {string} name
 * @property {AdapterMode|AdapterMode[]} [mode]
 * @property {AdapterTask[]} [supportedTasks]
 * @property {AdapterSafety} [safety]
 * @property {AdapterCapabilities} [capabilities]
 * @property {AdapterOutputSchemas} [outputSchemas]
 * @property {(url:string)=>boolean} matchUrl
 * @property {(url:string, context?: AdapterContext)=>Promise<ContentResult|null>} [extractContent]
 * @property {(url:string, args:object, helpers?:object, context?:AdapterContext)=>Promise<CommentResult|null>} [extractComments]
 */

export {};
