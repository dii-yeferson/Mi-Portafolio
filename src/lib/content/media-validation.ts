export {
  hasExpectedAssetSignature,
  inspectMp4,
  isSupportedProjectVideoDuration,
  isSupportedProjectVideoSize,
  MAX_PROJECT_VIDEO_DURATION_SECONDS,
  MAX_PROJECT_VIDEO_SIZE_BYTES,
  MIN_PROJECT_VIDEO_DURATION_SECONDS,
  validateProjectVideo,
} from '../../../supabase/functions/_shared/media-validation'
export type {
  Mp4Metadata,
  ProjectVideoValidationResult,
} from '../../../supabase/functions/_shared/media-validation'
