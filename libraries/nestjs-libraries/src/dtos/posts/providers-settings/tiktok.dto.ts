import {
  IsBoolean, ValidateIf, IsIn, IsString, MaxLength, IsOptional, Equals
} from 'class-validator';

export class TikTokDto {
  @ValidateIf((p) => p.title)
  @MaxLength(90)
  title: string;

  @IsIn(
    [
      'PUBLIC_TO_EVERYONE',
      'MUTUAL_FOLLOW_FRIENDS',
      'FOLLOWER_OF_CREATOR',
      'SELF_ONLY',
    ],
    { message: 'Please select who can see your video before publishing.' }
  )
  @IsString({ message: 'Please select who can see your video before publishing.' })
  privacy_level:
    | 'PUBLIC_TO_EVERYONE'
    | 'MUTUAL_FOLLOW_FRIENDS'
    | 'FOLLOWER_OF_CREATOR'
    | 'SELF_ONLY';

  // Duet/Stitch do not apply to photo posts (checkboxes are hidden there),
  // so they are optional; when present they must be boolean.
  @IsBoolean()
  @IsOptional()
  duet: boolean;

  @IsBoolean()
  @IsOptional()
  stitch: boolean;

  @IsBoolean()
  comment: boolean;

  @IsIn(['yes', 'no'])
  autoAddMusic: 'yes' | 'no';

  @IsBoolean()
  @IsOptional()
  disclose: boolean;

  // When commercial disclosure is ON, at least one of "Your Brand" /
  // "Branded Content" must be selected (TikTok Content Sharing Guidelines).
  // If disclose is on and "Your Brand" is not selected, "Branded Content"
  // must be true — otherwise the form is invalid and publishing is blocked.
  @ValidateIf((o) => o.disclose === true && o.brand_organic_toggle !== true)
  @Equals(true, {
    message:
      'You need to indicate if your content promotes yourself, a third party, or both',
  })
  brand_content_toggle: boolean;

  @IsBoolean()
  @IsOptional()
  video_made_with_ai: boolean;

  @IsBoolean()
  @IsOptional()
  brand_organic_toggle: boolean;

  @IsIn(['DIRECT_POST', 'UPLOAD'])
  @IsString()
  content_posting_method: 'DIRECT_POST' | 'UPLOAD';
}
