/**
 * @typedef {'search'|'detail'|'creator'|'comments'|'feed'|'sitemap'|'generic_web'} PlatformTask
 */

/**
 * @typedef {'mock'|'public'|'official_api_planned'|'real_disabled'} PlatformMode
 */

/**
 * @typedef {Object} PlatformSafetyStatus
 * @property {boolean} [publicWebOnly]
 * @property {boolean} [noLogin]
 * @property {boolean} [noCookies]
 * @property {boolean} [noCaptchaBypass]
 * @property {boolean} [noProxyRotation]
 * @property {boolean} [noPrivateNetworkAccess]
 * @property {string[]} [notes]
 */

/**
 * @typedef {Object} PlatformAdapterCapabilities
 * @property {boolean} [search]
 * @property {boolean} [detail]
 * @property {boolean} [comments]
 * @property {boolean} [nestedComments]
 * @property {boolean} [creator]
 * @property {boolean} [feed]
 * @property {boolean} [sitemap]
 * @property {boolean} [genericWeb]
 * @property {boolean} [mock]
 * @property {boolean} [publicMode]
 * @property {boolean} [officialApiPlanned]
 * @property {boolean} [realModeAvailable]
 * @property {boolean} [realModeEnabled]
 * @property {boolean} [requiresCredentials]
 */

/**
 * @typedef {Object} PlatformOutputSchemas
 * @property {string} [content]
 * @property {string} [comments]
 * @property {string[]} [records]
 */

/**
 * @typedef {Object} SearchTaskInput
 * @property {string} keyword
 * @property {string} platform
 * @property {number} [limit]
 * @property {string} [cursor]
 * @property {Object} [filters]
 */

/**
 * @typedef {Object} DetailTaskInput
 * @property {string} url
 * @property {string} id
 * @property {string} platform
 */

/**
 * @typedef {Object} CommentsTaskInput
 * @property {string} url
 * @property {string} id
 * @property {string} platform
 * @property {number} [limit]
 * @property {number} [pages]
 * @property {string} [sort]
 * @property {boolean} [includeNested]
 */

/**
 * @typedef {Object} CreatorTaskInput
 * @property {string} url
 * @property {string} id
 * @property {string} platform
 * @property {number} [limit]
 */

/**
 * @typedef {Object} PlatformAdapter
 * @property {string} id
 * @property {string} name
 * @property {string} [displayName]
 * @property {PlatformMode|PlatformMode[]} [mode]
 * @property {PlatformSafetyStatus} [safetyStatus]
 * @property {PlatformOutputSchemas} [outputSchemas]
 * @property {PlatformTask[]} [supportedTasks]
 * @property {PlatformAdapterCapabilities} [capabilities]
 * @property {(url:string)=>boolean} matchUrl
 * @property {(input:DetailTaskInput, context?: object)=>Promise<any>|any} [detail]
 * @property {(input:CommentsTaskInput, context?: object)=>Promise<any>|any} [comments]
 * @property {(input:SearchTaskInput, context?: object)=>Promise<any>|any} [search]
 * @property {(input:CreatorTaskInput, context?: object)=>Promise<any>|any} [creator]
 * @property {(url:string, context?: object)=>Promise<any>|any} [extractContent]
 * @property {(url:string, args?:object, helpers?:object, context?:object)=>Promise<any>|null} [extractComments]
 */

export {};
