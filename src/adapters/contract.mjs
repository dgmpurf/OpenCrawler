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
 * @property {(url:string)=>boolean} matchUrl
 * @property {(url:string, context?: AdapterContext)=>Promise<ContentResult|null>} [extractContent]
 * @property {(url:string, args:object, helpers?:object, context?:AdapterContext)=>Promise<CommentResult|null>} [extractComments]
 */

export {};

