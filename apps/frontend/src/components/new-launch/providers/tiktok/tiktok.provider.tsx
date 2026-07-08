'use client';

import {
  FC,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { TikTokDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/tiktok.dto';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { Select } from '@gitroom/react/form/select';
import { Checkbox } from '@gitroom/react/form/checkbox';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { useCustomProviderFunction } from '@gitroom/frontend/components/launches/helpers/use.custom.provider.function';
import { Input } from '@gitroom/react/form/input';
import { TiktokPreview } from '@gitroom/frontend/components/new-launch/providers/tiktok/tiktok.preview';

type CreatorInfo = {
  nickname?: string;
  username?: string;
  avatarUrl?: string;
  privacyLevelOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number | null;
  canPost: boolean;
};

const ALL_PRIVACY = [
  'PUBLIC_TO_EVERYONE',
  'MUTUAL_FOLLOW_FRIENDS',
  'FOLLOWER_OF_CREATOR',
  'SELF_ONLY',
];

// Latest max video duration (seconds) returned by Creator Info, shared with the
// checkValidity callback below so publishing is blocked for too-long videos.
let creatorMaxDuration: number | null = null;

const getVideoDuration = (url: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = url;
    video.preload = 'metadata';
    video.onloadedmetadata = () => resolve(video.duration);
    video.onerror = () => reject(new Error('Failed to load video metadata.'));
  });

const TikTokSettings: FC<{
  values?: any;
}> = (props) => {
  const { watch, register, setValue } = useSettings();
  const { value } = useIntegration();
  const customFunc = useCustomProviderFunction();
  const t = useT();

  const [creatorInfo, setCreatorInfo] = useState<CreatorInfo | undefined>();
  const [creatorError, setCreatorError] = useState(false);
  const [durationError, setDurationError] = useState<string | undefined>();

  const isPhoto = useMemo(() => {
    const imgs = value?.[0]?.image || [];
    return (
      imgs.length > 0 &&
      imgs.every((p: any) => (p?.path?.indexOf?.('mp4') ?? -1) === -1)
    );
  }, [value]);

  const isTitle = isPhoto;

  const videoPath = useMemo(() => {
    const imgs = value?.[0]?.image || [];
    return imgs.find((p: any) => (p?.path?.indexOf?.('mp4') ?? -1) > -1)?.path;
  }, [value]);

  const disclose = watch('disclose');
  const brand_organic_toggle = watch('brand_organic_toggle');
  const brand_content_toggle = watch('brand_content_toggle');
  const content_posting_method = watch('content_posting_method');
  const privacy_level = watch('privacy_level');
  const isUploadMode = content_posting_method === 'UPLOAD';

  // Point 1: pull the latest Creator Info before letting the user post.
  useEffect(() => {
    let active = true;
    customFunc
      .get('creatorInfo')
      .then((data: CreatorInfo) => {
        if (!active) return;
        setCreatorInfo(data);
        creatorMaxDuration = data?.maxVideoPostDurationSec ?? null;
        setCreatorError(!data || data.canPost === false);
      })
      .catch(() => active && setCreatorError(true));
    return () => {
      active = false;
    };
  }, []);

  // TikTok policy: Branded Content cannot be posted with a private ("Self only")
  // audience. Clear the choice if it becomes invalid.
  useEffect(() => {
    if (brand_content_toggle && privacy_level === 'SELF_ONLY') {
      setValue('privacy_level', '', { shouldValidate: true });
    }
  }, [brand_content_toggle, privacy_level, setValue]);

  // Interactions disabled by Creator Info must be forced off.
  useEffect(() => {
    if (!creatorInfo) return;
    if (creatorInfo.commentDisabled) setValue('comment', false);
    if (creatorInfo.duetDisabled) setValue('duet', false);
    if (creatorInfo.stitchDisabled) setValue('stitch', false);
  }, [creatorInfo, setValue]);

  // Point 1: validate the selected video against max_video_post_duration_sec.
  useEffect(() => {
    setDurationError(undefined);
    if (!videoPath || !creatorInfo?.maxVideoPostDurationSec) return;
    let active = true;
    getVideoDuration(videoPath)
      .then((duration) => {
        if (!active) return;
        if (duration > (creatorInfo.maxVideoPostDurationSec as number)) {
          setDurationError(
            t(
              'tiktok_video_too_long',
              `This video is longer than the ${creatorInfo.maxVideoPostDurationSec}s allowed for this TikTok account.`
            )
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [videoPath, creatorInfo, t]);

  const privacyLabels: Record<string, string> = {
    PUBLIC_TO_EVERYONE: t('public_to_everyone', 'Public to everyone'),
    MUTUAL_FOLLOW_FRIENDS: t('mutual_follow_friends', 'Mutual follow friends'),
    FOLLOWER_OF_CREATOR: t('follower_of_creator', 'Follower of creator'),
    SELF_ONLY: t('self_only', 'Self only'),
  };
  // Once Creator Info is loaded, strictly follow privacy_level_options from the
  // API (empty = creator can't post now → no selectable option → blocked).
  // Before it loads (or on API failure) fall back to the full list.
  const privacyOptions = creatorInfo
    ? creatorInfo.privacyLevelOptions
    : ALL_PRIVACY;

  const contentPostingMethod = [
    {
      value: 'DIRECT_POST',
      label: t(
        'post_content_directly_to_tiktok',
        'Post content directly to TikTok'
      ),
    },
    {
      value: 'UPLOAD',
      label: t(
        'upload_content_to_tiktok_without_posting',
        'Upload content to TikTok without posting it'
      ),
    },
  ];
  const yesNo = [
    {
      value: 'yes',
      label: t('yes', 'Yes'),
    },
    {
      value: 'no',
      label: t('no', 'No'),
    },
  ];

  const commentDisabled = isUploadMode || !!creatorInfo?.commentDisabled;
  const duetDisabled = isUploadMode || !!creatorInfo?.duetDisabled;
  const stitchDisabled = isUploadMode || !!creatorInfo?.stitchDisabled;

  // Commercial disclosure label: Branded Content -> "Paid partnership",
  // Your Brand (or not chosen yet) -> "Promotional content".
  const disclosureLabel = brand_content_toggle
    ? t('label_paid_partnership', 'Paid partnership')
    : t('label_promotional_content', 'Promotional content');

  const needsBrandSelection =
    disclose && !brand_organic_toggle && !brand_content_toggle;

  return (
    <div className="flex flex-col">
      {creatorError && (
        <div className="bg-red-500/20 border border-red-500 text-red-300 p-[10px] mb-[15px] rounded-[8px] text-[14px]">
          {t(
            'tiktok_cannot_post_now',
            'This TikTok account can’t post right now (posting limit reached or info unavailable). Please try again later.'
          )}
        </div>
      )}
      {isTitle && <Input label="Title" {...register('title')} maxLength={90} />}
      <Select
        label={t('label_who_can_see_this_video', 'Who can see this video?')}
        disabled={isUploadMode}
        {...register('privacy_level', {
          value: '',
        })}
      >
        <option value="">{t('select', 'Select')}</option>
        {privacyOptions.map((item) => {
          const disabledForBranded =
            brand_content_toggle && item === 'SELF_ONLY';
          return (
            <option key={item} value={item} disabled={disabledForBranded}>
              {privacyLabels[item] || item}
              {disabledForBranded
                ? t(
                    'not_available_for_branded_content',
                    ' (not available for branded content)'
                  )
                : ''}
            </option>
          );
        })}
      </Select>
      <div className="text-[14px] mt-[10px] mb-[18px] text-balance">
        {t(
          'choose_upload_without_posting_description',
          `Choose upload without posting if you want to review and edit your content within TikTok's app before publishing.
        This gives you access to TikTok's built-in editing tools and lets you make final adjustments before posting.`
        )}
      </div>
      <Select
        label={t('label_content_posting_method', 'Content posting method')}
        {...register('content_posting_method', {
          value: 'DIRECT_POST',
        })}
      >
        <option value="">{t('select', 'Select')}</option>
        {contentPostingMethod.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
      <Select
        label={t('label_auto_add_music', 'Auto add music')}
        {...register('autoAddMusic', {
          value: 'no',
        })}
      >
        <option value="">{t('select', 'Select')}</option>
        {yesNo.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
      <div className="text-[14px] mt-[10px] mb-[24px] text-balance">
        {t(
          'this_feature_available_only_for_photos',
          'This feature available only for photos, it will add a default music that\n        you can change later.'
        )}
      </div>
      {durationError && (
        <div className="text-[14px] text-red-400 mb-[15px]">{durationError}</div>
      )}
      <hr className="mb-[15px] border-tableBorder" />
      <div className="text-[14px] mb-[10px]">
        {t('allow_user_to', 'Allow User To:')}
      </div>
      <div className="flex gap-[40px]">
        {/* The shared Checkbox has no `disabled` support, so greying + blocking
            interaction is done on the wrapper (opacity + pointer-events-none). */}
        <div className={clsx(commentDisabled && 'opacity-40 pointer-events-none')}>
          <Checkbox
            label={t('label_comments', 'Comments')}
            variant="hollow"
            {...register('comment', {
              value: false,
            })}
          />
        </div>
        {!isPhoto && (
          <div className={clsx(duetDisabled && 'opacity-40 pointer-events-none')}>
            <Checkbox
              variant="hollow"
              label={t('label_duet', 'Duet')}
              {...register('duet', {
                value: false,
              })}
            />
          </div>
        )}
        {!isPhoto && (
          <div
            className={clsx(stitchDisabled && 'opacity-40 pointer-events-none')}
          >
            <Checkbox
              label={t('label_stitch', 'Stitch')}
              variant="hollow"
              {...register('stitch', {
                value: false,
              })}
            />
          </div>
        )}
      </div>
      <hr className="my-[15px] mb-[25px] border-tableBorder" />
      <div className="flex flex-col gap-[20px]">
        <Checkbox
          label={t('video_made_with_ai', 'Video made with AI')}
          variant="hollow"
          {...register('video_made_with_ai', {
            value: false,
          })}
        />
        <Checkbox
          variant="hollow"
          label={t('label_disclose_video_content', 'Disclose Video Content')}
          disabled={isUploadMode}
          {...register('disclose', {
            value: false,
          })}
        />
        {disclose && (
          <div className="bg-tableBorder p-[10px] mt-[10px] rounded-[10px] flex gap-[20px] items-center">
            <div>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M22.201 17.6335L14.0026 3.39569C13.7977 3.04687 13.5052 2.75764 13.1541 2.55668C12.803 2.35572 12.4055 2.25 12.001 2.25C11.5965 2.25 11.199 2.35572 10.8479 2.55668C10.4968 2.75764 10.2043 3.04687 9.99944 3.39569L1.80101 17.6335C1.60388 17.9709 1.5 18.3546 1.5 18.7454C1.5 19.1361 1.60388 19.5199 1.80101 19.8572C2.00325 20.2082 2.29523 20.499 2.64697 20.6998C2.99871 20.9006 3.39755 21.0043 3.80257 21.0001H20.1994C20.6041 21.0039 21.0026 20.9001 21.354 20.6993C21.7054 20.4985 21.997 20.2079 22.1991 19.8572C22.3965 19.52 22.5007 19.1364 22.5011 18.7456C22.5014 18.3549 22.3978 17.9711 22.201 17.6335ZM11.251 9.75006C11.251 9.55115 11.33 9.36038 11.4707 9.21973C11.6113 9.07908 11.8021 9.00006 12.001 9.00006C12.1999 9.00006 12.3907 9.07908 12.5313 9.21973C12.672 9.36038 12.751 9.55115 12.751 9.75006V13.5001C12.751 13.699 12.672 13.8897 12.5313 14.0304C12.3907 14.171 12.1999 14.2501 12.001 14.2501C11.8021 14.2501 11.6113 14.171 11.4707 14.0304C11.33 13.8897 11.251 13.699 11.251 13.5001V9.75006ZM12.001 18.0001C11.7785 18.0001 11.561 17.9341 11.376 17.8105C11.191 17.6868 11.0468 17.5111 10.9616 17.3056C10.8765 17.1 10.8542 16.8738 10.8976 16.6556C10.941 16.4374 11.0482 16.2369 11.2055 16.0796C11.3628 15.9222 11.5633 15.8151 11.7815 15.7717C11.9998 15.7283 12.226 15.7505 12.4315 15.8357C12.6371 15.9208 12.8128 16.065 12.9364 16.25C13.06 16.4351 13.126 16.6526 13.126 16.8751C13.126 17.1734 13.0075 17.4596 12.7965 17.6706C12.5855 17.8815 12.2994 18.0001 12.001 18.0001Z"
                  fill="white"
                />
              </svg>
            </div>
            <div>
              {t('your_content_will_be_labeled', 'Your content will be labeled')}{' '}
              &quot;{disclosureLabel}&quot;.
              <br />
              {t(
                'this_cannot_be_changed_once_posted',
                'This cannot be changed once your video is posted.'
              )}
            </div>
          </div>
        )}
        <div className="text-[14px] my-[10px] text-balance">
          {t(
            'turn_on_to_disclose_video_promotes',
            'Turn on to disclose that this video promotes goods or services in\n          exchange for something of value. You video could promote yourself, a\n          third party, or both.'
          )}
        </div>
      </div>
      <div className={clsx(!disclose && 'invisible h-0 overflow-hidden', 'mt-[20px]')}>
        <Checkbox
          variant="hollow"
          label={t('label_your_brand', 'Your brand')}
          disabled={isUploadMode}
          {...register('brand_organic_toggle', {
            value: false,
          })}
        />
        <div className="text-balance my-[10px] text-[14px]">
          {t(
            'you_are_promoting_yourself',
            'You are promoting yourself or your own brand.'
          )}
          <br />
          {t(
            'this_video_will_be_classified_brand_organic',
            'This video will be classified as Brand Organic.'
          )}
        </div>
        <Checkbox
          variant="hollow"
          label={t('label_branded_content', 'Branded content')}
          disabled={isUploadMode}
          {...register('brand_content_toggle', {
            value: false,
          })}
        />
        <div className="text-balance my-[10px] text-[14px]">
          {t(
            'you_are_promoting_another_brand',
            'You are promoting another brand or a third party.'
          )}
          <br />
          {t(
            'this_video_will_be_classified_branded_content',
            'This video will be classified as Branded Content.'
          )}
        </div>
        {needsBrandSelection && (
          <div className="text-[14px] text-red-400 my-[10px] text-balance">
            {t(
              'indicate_promotion_required',
              'You need to indicate if your content promotes yourself, a third party, or both'
            )}
          </div>
        )}
        {(brand_organic_toggle || brand_content_toggle) && (
          <div className="my-[10px] text-[14px] text-balance">
            {t(
              'by_posting_you_agree_to_tiktoks',
              "By posting, you agree to TikTok's"
            )}
            {[
              brand_content_toggle ? (
                <a
                  key="bc"
                  target="_blank"
                  className="text-[#B69DEC] hover:underline"
                  href="https://www.tiktok.com/legal/page/global/bc-policy/en"
                >
                  {t('branded_content_policy', 'Branded Content Policy')}
                </a>
              ) : undefined,
              brand_content_toggle ? <> {t('and', 'and')} </> : undefined,
              brand_organic_toggle || brand_content_toggle ? (
                <a
                  key="music"
                  target="_blank"
                  className="text-[#B69DEC] hover:underline"
                  href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
                >
                  {t('music_usage_confirmation', 'Music Usage Confirmation')}
                </a>
              ) : undefined,
            ].filter((f) => f)}
          </div>
        )}
      </div>
      <div className="text-[14px] mt-[20px] text-balance opacity-80">
        {t(
          'after_publishing_processing_note',
          'After publishing, your content may take several minutes to process and appear on your TikTok profile.'
        )}
      </div>
    </div>
  );
};
export default withProvider({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: TikTokSettings,
  comments: false,
  CustomPreviewComponent: TiktokPreview,
  dto: TikTokDto,
  checkValidity: async (items) => {
    const [firstItems] = items ?? [];
    if ((firstItems?.length ?? 0) === 0) {
      return 'No video / images selected';
    }
    if (
      (firstItems?.length ?? 0) > 1 &&
      firstItems?.some((p) => (p?.path?.indexOf?.('mp4') ?? -1) > -1)
    ) {
      return 'Only pictures are supported when selecting multiple items';
    } else if (
      firstItems?.length !== 1 &&
      (firstItems?.[0]?.path?.indexOf?.('mp4') ?? -1) > -1
    ) {
      return 'You need one media';
    }
    // Enforce TikTok's per-account max video duration when known.
    const videoItem = firstItems?.find(
      (p) => (p?.path?.indexOf?.('mp4') ?? -1) > -1
    );
    if (videoItem?.path && creatorMaxDuration) {
      try {
        const duration = await getVideoDuration(videoItem.path);
        if (duration > creatorMaxDuration) {
          return `This video is longer than the ${creatorMaxDuration}s allowed for this TikTok account.`;
        }
      } catch (e) {
        /* ignore metadata read errors */
      }
    }
    return true;
  },
  maximumCharacters: 2000,
});
