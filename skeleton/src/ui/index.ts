export { PaperApp, type PaperAppProps } from "./PaperApp.tsx";
export { PhotoCapture, ACCEPTED_IMAGE_TYPES, type PhotoCaptureProps } from "./PhotoCapture.tsx";
export { CorrectionScreen, type CorrectionScreenProps } from "./CorrectionScreen.tsx";
export { IssueNote, issueClass, issuesAt, issuesUnder, formatPath } from "./issues.tsx";
export { createApiClient, type ApiClient, type ApiResult, type ClientError } from "./api-client.ts";
export { computeTargetSize, prepareImage, MAX_EDGE_PX } from "./image-prep.ts";
