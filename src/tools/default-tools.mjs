import {
  opencrawlerExportSentigraphTool,
  opencrawlerGetJobTool,
  opencrawlerGetResultTool,
  opencrawlerRunTool,
  opencrawlerSubmitJobTool,
} from './opencrawler-tool.mjs';

export const defaultTools = [
  opencrawlerRunTool,
  opencrawlerSubmitJobTool,
  opencrawlerGetJobTool,
  opencrawlerGetResultTool,
  opencrawlerExportSentigraphTool,
];
