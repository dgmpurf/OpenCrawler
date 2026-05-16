/**
 * @typedef {Object} RawItemExport
 * @property {string} runId
 * @property {string} itemId
 * @property {string} url
 * @property {string} finalUrl
 * @property {string} adapterId
 * @property {string} source
 * @property {number} depth
 * @property {string} from
 * @property {string} fetchedAt
 * @property {number|string} status
 * @property {boolean} success
 * @property {string|null} error
 * @property {string} title
 * @property {string} text
 * @property {string} author
 * @property {string} publishedAt
 * @property {Object} metadata
 */

/**
 * @typedef {Object} ArticleExport
 * @property {string} runId
 * @property {string} itemId
 * @property {string} url
 * @property {string} finalUrl
 * @property {string} source
 * @property {string} title
 * @property {string} text
 * @property {string} author
 * @property {string} publishedAt
 * @property {string} description
 * @property {string[]} images
 * @property {string[]} links
 * @property {number} contentChars
 * @property {string} language
 * @property {number} extractionQuality
 * @property {boolean} templateChanged
 * @property {string} templateSeverity
 * @property {string} createdAt
 */

/**
 * @typedef {Object} CommentExport
 * @property {string} runId
 * @property {string} itemId
 * @property {string} commentId
 * @property {string} parentCommentId
 * @property {string} url
 * @property {string} source
 * @property {string} platform
 * @property {string} user
 * @property {string} uid
 * @property {string} text
 * @property {number} likes
 * @property {number} repliesCount
 * @property {string} createdAt
 * @property {number} level
 * @property {Object} metadata
 */

/**
 * @typedef {Object} SentigraphInput
 * @property {string} runId
 * @property {string} recordId
 * @property {string} recordType
 * @property {string} source
 * @property {string} platform
 * @property {string} url
 * @property {string} title
 * @property {string} text
 * @property {string} author
 * @property {string} user
 * @property {string} uid
 * @property {string} publishedAt
 * @property {string} collectedAt
 * @property {{likes:number,repliesCount:number}} engagement
 * @property {string|null} parentId
 * @property {string|null} threadId
 * @property {string} language
 * @property {Object} metadata
 */

/**
 * Raw item + article/comment + sentigraph schemas live in JSDoc so downstream
 * consumers can treat exported records as a stable contract.
 */