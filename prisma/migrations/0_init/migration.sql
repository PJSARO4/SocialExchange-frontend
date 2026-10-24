-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('IMAGE', 'VIDEO', 'CAROUSEL', 'REELS');

-- CreateEnum
CREATE TYPE "ScheduleStatus" AS ENUM ('PENDING', 'QUEUED', 'PROCESSING', 'PUBLISHED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AutomationType" AS ENUM ('ENGAGEMENT', 'FOLLOW', 'DM', 'COMMENT');

-- CreateEnum
CREATE TYPE "ActionType" AS ENUM ('LIKE', 'COMMENT', 'FOLLOW', 'UNFOLLOW', 'DM', 'PUBLISH');

-- CreateEnum
CREATE TYPE "TargetType" AS ENUM ('POST', 'USER', 'STORY');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RATE_LIMITED');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('PUBLISH_POST', 'AUTO_LIKE', 'AUTO_COMMENT', 'AUTO_FOLLOW', 'AUTO_DM', 'FETCH_ANALYTICS');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'LOCKED', 'PROCESSING', 'COMPLETED', 'FAILED', 'DEAD_LETTER');

-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('INSTAGRAM', 'FACEBOOK', 'TIKTOK', 'TWITTER', 'YOUTUBE', 'LINKEDIN');

-- CreateEnum
CREATE TYPE "ControlMode" AS ENUM ('AUTOPILOT', 'ESCROW', 'MANUAL', 'OBSERVATION');

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('IMAGE', 'VIDEO', 'CAROUSEL', 'STORY', 'REEL');

-- CreateEnum
CREATE TYPE "ContentSource" AS ENUM ('UPLOAD', 'CSV_IMPORT', 'CLOUD_SYNC', 'AI_GENERATED');

-- CreateEnum
CREATE TYPE "PostStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PENDING_REVIEW', 'POSTING', 'POSTED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WalletTransactionType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'IPO_FEE', 'BUY_SHARES', 'SELL_SHARES', 'TRADING_FEE', 'CREATOR_ROYALTY', 'MARKET_MAKER_BUY', 'MARKET_MAKER_SELL', 'REFUND');

-- CreateEnum
CREATE TYPE "BrandStatus" AS ENUM ('PENDING_IPO', 'ACTIVE', 'HALTED', 'DELISTED');

-- CreateEnum
CREATE TYPE "OrderSide" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('MARKET', 'LIMIT');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'PARTIAL', 'FILLED', 'CANCELLED', 'EXPIRED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CounterpartyType" AS ENUM ('USER', 'MARKET_MAKER');

-- CreateEnum
CREATE TYPE "PriceInterval" AS ENUM ('MINUTE_1', 'MINUTE_5', 'MINUTE_15', 'HOUR_1', 'HOUR_4', 'DAY_1', 'WEEK_1');

-- CreateEnum
CREATE TYPE "KycDocumentType" AS ENUM ('PASSPORT', 'NATIONAL_ID', 'DRIVERS_LICENSE');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "KycRiskLevel" AS ENUM ('LOW', 'STANDARD', 'HIGH', 'BLOCKED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('TRADE_EXECUTED', 'ORDER_FILLED', 'ORDER_CANCELLED', 'ESCROW_STATUS_CHANGE', 'ESCROW_PAYMENT_RECEIVED', 'ESCROW_COMPLETED', 'ESCROW_DISPUTED', 'AUTOMATION_TRIGGERED', 'AUTOMATION_RATE_LIMITED', 'POST_PUBLISHED', 'POST_FAILED', 'KYC_STATUS_CHANGE', 'WALLET_DEPOSIT', 'WALLET_WITHDRAWAL', 'SYSTEM_ALERT');

-- CreateEnum
CREATE TYPE "EscrowStatus" AS ENUM ('LISTED', 'OFFER_PENDING', 'OFFER_ACCEPTED', 'PAYMENT_PENDING', 'FUNDS_HELD', 'CREDENTIALS_SENT', 'VERIFICATION_PENDING', 'COMPLETED', 'DISPUTED', 'REFUNDED', 'CANCELLED', 'EXPIRED', 'TRANSFER_PREP');

-- CreateEnum
CREATE TYPE "ChannelType" AS ENUM ('DIRECT', 'GROUP', 'SUPPORT', 'ESCROW');

-- CreateEnum
CREATE TYPE "ChannelRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "MessageType" AS ENUM ('TEXT', 'IMAGE', 'FILE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AdCampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('ACTIVE', 'PAUSED', 'EXPIRED', 'DELISTED');

-- CreateEnum
CREATE TYPE "SaleStatus" AS ENUM ('AVAILABLE', 'PENDING', 'SOLD', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "password" TEXT,
    "lastActiveAt" TIMESTAMP(3),
    "lastActivity" TEXT,
    "lastPath" TEXT,
    "lastCity" TEXT,
    "lastRegion" TEXT,
    "lastCountry" TEXT,
    "lastLat" DOUBLE PRECISION,
    "lastLng" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "SocialFeed" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "platformAccountId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "profilePictureUrl" TEXT,
    "accessToken" TEXT NOT NULL,
    "accessTokenExpires" TIMESTAMP(3),
    "refreshToken" TEXT,
    "isConnected" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "automationEnabled" BOOLEAN NOT NULL DEFAULT false,
    "controlMode" "ControlMode" NOT NULL DEFAULT 'MANUAL',
    "followers" INTEGER NOT NULL DEFAULT 0,
    "following" INTEGER NOT NULL DEFAULT 0,
    "postsCount" INTEGER NOT NULL DEFAULT 0,
    "engagementRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avgLikesPerPost" INTEGER NOT NULL DEFAULT 0,
    "avgCommentsPerPost" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialFeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedMetricsHistory" (
    "id" TEXT NOT NULL,
    "feedId" TEXT NOT NULL,
    "followers" INTEGER NOT NULL,
    "following" INTEGER NOT NULL,
    "postsCount" INTEGER NOT NULL,
    "engagementRate" DOUBLE PRECISION NOT NULL,
    "impressions" INTEGER,
    "reach" INTEGER,
    "profile_views" INTEGER,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedMetricsHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Content" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ContentType" NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "fileName" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "storageUrl" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "duration" INTEGER,
    "tags" TEXT[],
    "source" "ContentSource" NOT NULL DEFAULT 'UPLOAD',
    "aiCaption" TEXT,
    "aiHashtags" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduledPost" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feedId" TEXT NOT NULL,
    "contentId" TEXT,
    "caption" TEXT NOT NULL,
    "hashtags" TEXT[],
    "mediaUrls" TEXT[],
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "status" "PostStatus" NOT NULL DEFAULT 'SCHEDULED',
    "postedAt" TIMESTAMP(3),
    "platformPostId" TEXT,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduledPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduled_posts_new" (
    "id" TEXT NOT NULL,
    "feed_id" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "media_urls" TEXT[],
    "media_type" "MediaType" NOT NULL DEFAULT 'IMAGE',
    "scheduled_for" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "status" "ScheduleStatus" NOT NULL DEFAULT 'PENDING',
    "published_at" TIMESTAMP(3),
    "instagram_post_id" TEXT,
    "job_id" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheduled_posts_new_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_rules" (
    "id" TEXT NOT NULL,
    "feed_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AutomationType" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "run_interval" INTEGER,
    "last_run_at" TIMESTAMP(3),
    "next_run_at" TIMESTAMP(3),
    "actions_today" INTEGER NOT NULL DEFAULT 0,
    "actions_total" INTEGER NOT NULL DEFAULT 0,
    "stats_reset_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_actions" (
    "id" TEXT NOT NULL,
    "rule_id" TEXT NOT NULL,
    "feed_id" TEXT NOT NULL,
    "action_type" "ActionType" NOT NULL,
    "target_type" "TargetType" NOT NULL,
    "target_id" TEXT,
    "target_username" TEXT,
    "content" TEXT,
    "status" "ActionStatus" NOT NULL DEFAULT 'PENDING',
    "executed_at" TIMESTAMP(3),
    "error_message" TEXT,
    "job_id" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limits" (
    "id" TEXT NOT NULL,
    "feed_id" TEXT NOT NULL,
    "action_type" "ActionType" NOT NULL,
    "daily_limit" INTEGER NOT NULL DEFAULT 100,
    "hourly_limit" INTEGER NOT NULL DEFAULT 30,
    "daily_count" INTEGER NOT NULL DEFAULT 0,
    "hourly_count" INTEGER NOT NULL DEFAULT 0,
    "daily_reset_at" TIMESTAMP(3) NOT NULL,
    "hourly_reset_at" TIMESTAMP(3) NOT NULL,
    "blocked_until" TIMESTAMP(3),
    "block_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_queue" (
    "id" TEXT NOT NULL,
    "queue_name" TEXT NOT NULL,
    "job_type" "JobType" NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "feed_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "scheduled_for" TIMESTAMP(3),
    "priority" INTEGER NOT NULL DEFAULT 0,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "processed_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "last_error" TEXT,
    "worker_id" TEXT,
    "locked_at" TIMESTAMP(3),
    "lock_expiry" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_queue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_config" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "balance" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "locked_balance" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_deposited" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_withdrawn" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_trading_volume" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_transactions" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "type" "WalletTransactionType" NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "balance_before" DECIMAL(18,4) NOT NULL,
    "balance_after" DECIMAL(18,4) NOT NULL,
    "usd_amount" DECIMAL(18,2),
    "exchange_rate" DECIMAL(18,4),
    "fee_amount" DECIMAL(18,4),
    "fee_percentage" DECIMAL(5,2),
    "order_id" TEXT,
    "brand_id" TEXT,
    "payment_provider" TEXT,
    "payment_id" TEXT,
    "payment_status" TEXT,
    "description" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brands" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "logo_url" TEXT,
    "banner_url" TEXT,
    "social_feed_id" TEXT,
    "instagram_handle" TEXT,
    "tiktok_handle" TEXT,
    "twitter_handle" TEXT,
    "youtube_handle" TEXT,
    "shares_issued" DECIMAL(18,4) NOT NULL,
    "shares_outstanding" DECIMAL(18,4) NOT NULL,
    "shares_in_reserve" DECIMAL(18,4) NOT NULL,
    "current_price" DECIMAL(18,4) NOT NULL,
    "previous_price" DECIMAL(18,4) NOT NULL,
    "ipo_price" DECIMAL(18,4) NOT NULL,
    "market_cap" DECIMAL(18,4) NOT NULL,
    "volume_24h" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "price_change_24h" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "all_time_high" DECIMAL(18,4) NOT NULL,
    "all_time_low" DECIMAL(18,4) NOT NULL,
    "total_royalties" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "status" "BrandStatus" NOT NULL DEFAULT 'ACTIVE',
    "ipo_date" TIMESTAMP(3) NOT NULL,
    "delisted_at" TIMESTAMP(3),
    "delist_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shareholdings" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "locked_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_cost" DECIMAL(18,4) NOT NULL,
    "average_cost" DECIMAL(18,4) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shareholdings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_orders" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "side" "OrderSide" NOT NULL,
    "order_type" "OrderType" NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "limit_price" DECIMAL(18,4),
    "filled_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "average_price" DECIMAL(18,4),
    "total_value" DECIMAL(18,4),
    "trading_fee" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "creator_royalty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "filled_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trades" (
    "id" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "side" "OrderSide" NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "price" DECIMAL(18,4) NOT NULL,
    "total_value" DECIMAL(18,4) NOT NULL,
    "counterparty_type" "CounterpartyType" NOT NULL,
    "counterparty_id" TEXT,
    "trading_fee" DECIMAL(18,4) NOT NULL,
    "creator_royalty" DECIMAL(18,4) NOT NULL,
    "net_value" DECIMAL(18,4) NOT NULL,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_history" (
    "id" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "open_price" DECIMAL(18,4) NOT NULL,
    "high_price" DECIMAL(18,4) NOT NULL,
    "low_price" DECIMAL(18,4) NOT NULL,
    "close_price" DECIMAL(18,4) NOT NULL,
    "volume" DECIMAL(18,4) NOT NULL,
    "volume_coins" DECIMAL(18,4) NOT NULL,
    "interval" "PriceInterval" NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liquidity_reserve" (
    "id" TEXT NOT NULL,
    "coin_balance" DECIMAL(18,4) NOT NULL,
    "total_ipo_fees" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_trading_fees" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_withdraw_fees" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_mm_profit" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "liquidity_reserve_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_maker_inventory" (
    "id" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "total_cost" DECIMAL(18,4) NOT NULL,
    "average_cost" DECIMAL(18,4) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_maker_inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kyc_submissions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "date_of_birth" TIMESTAMP(3) NOT NULL,
    "country" TEXT NOT NULL,
    "nationality" TEXT,
    "document_type" "KycDocumentType" NOT NULL,
    "document_url" TEXT,
    "selfie_url" TEXT,
    "status" "KycStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "risk_level" "KycRiskLevel" NOT NULL DEFAULT 'STANDARD',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kyc_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "action_url" TEXT,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escrow_transactions" (
    "id" TEXT NOT NULL,
    "buyer_id" TEXT NOT NULL,
    "seller_id" TEXT NOT NULL,
    "listing_title" TEXT NOT NULL,
    "listing_platform" "Platform" NOT NULL,
    "listing_handle" TEXT,
    "listing_url" TEXT,
    "listing_price" DECIMAL(18,2) NOT NULL,
    "platform_fee" DECIMAL(18,2) NOT NULL,
    "seller_payout" DECIMAL(18,2) NOT NULL,
    "payment_method" TEXT,
    "stripe_payment_id" TEXT,
    "status" "EscrowStatus" NOT NULL DEFAULT 'LISTED',
    "transfer_prep_at" TIMESTAMP(3),
    "escrow_email" TEXT,
    "credentials_sent" BOOLEAN NOT NULL DEFAULT false,
    "credentials_sent_at" TIMESTAMP(3),
    "verified_by_buyer" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMP(3),
    "dispute_reason" TEXT,
    "dispute_resolved_by" TEXT,
    "dispute_resolution" TEXT,
    "payment_deadline" TIMESTAMP(3),
    "transfer_deadline" TIMESTAMP(3),
    "verification_deadline" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "escrow_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channels" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "type" "ChannelType" NOT NULL DEFAULT 'DIRECT',
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "last_message_at" TIMESTAMP(3),

    CONSTRAINT "channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_members" (
    "id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "ChannelRole" NOT NULL DEFAULT 'MEMBER',
    "is_muted" BOOLEAN NOT NULL DEFAULT false,
    "last_read_at" TIMESTAMP(3),
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channel_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "sender_id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "type" "MessageType" NOT NULL DEFAULT 'TEXT',
    "attachment_url" TEXT,
    "is_edited" BOOLEAN NOT NULL DEFAULT false,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_campaigns" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "feed_id" TEXT,
    "name" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "status" "AdCampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "budget_type" TEXT NOT NULL DEFAULT 'daily',
    "budget_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "budget_currency" TEXT NOT NULL DEFAULT 'USD',
    "bid_strategy" TEXT NOT NULL DEFAULT 'lowest_cost',
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "total_spend" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total_impressions" INTEGER NOT NULL DEFAULT 0,
    "total_clicks" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ad_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_items" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'single_image',
    "headline" TEXT,
    "primary_text" TEXT,
    "call_to_action" TEXT DEFAULT 'Learn More',
    "destination_url" TEXT,
    "media_urls" TEXT[],
    "target_locations" TEXT[],
    "target_age_min" INTEGER DEFAULT 18,
    "target_age_max" INTEGER DEFAULT 65,
    "target_genders" TEXT[],
    "target_interests" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'draft',
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "spend" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ad_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competitors" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "feed_id" TEXT,
    "handle" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "followers" INTEGER NOT NULL DEFAULT 0,
    "following" INTEGER NOT NULL DEFAULT 0,
    "posts_count" INTEGER NOT NULL DEFAULT 0,
    "engagement_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avg_likes" INTEGER NOT NULL DEFAULT 0,
    "avg_comments" INTEGER NOT NULL DEFAULT 0,
    "posts_per_week" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "follower_growth" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "content_mix_images" INTEGER NOT NULL DEFAULT 0,
    "content_mix_videos" INTEGER NOT NULL DEFAULT 0,
    "content_mix_carousels" INTEGER NOT NULL DEFAULT 0,
    "content_mix_reels" INTEGER NOT NULL DEFAULT 0,
    "posting_schedule" JSONB,
    "notes" TEXT,
    "last_refreshed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstagramAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "instagramUserId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "displayName" TEXT,
    "accountType" TEXT,
    "profilePictureUrl" TEXT,
    "biography" TEXT,
    "accessToken" TEXT NOT NULL,
    "accessTokenExpires" TIMESTAMP(3),
    "refreshToken" TEXT,
    "refreshTokenExpires" TIMESTAMP(3),
    "scopes" TEXT[],
    "tokenType" TEXT NOT NULL DEFAULT 'bearer',
    "isConnected" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "lastTokenRefreshAt" TIMESTAMP(3),
    "lastTokenRefreshError" TEXT,
    "cachedFollowers" INTEGER NOT NULL DEFAULT 0,
    "cachedFollowing" INTEGER NOT NULL DEFAULT 0,
    "cachedMediaCount" INTEGER NOT NULL DEFAULT 0,
    "cachedEngagementRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lastMetricsSyncAt" TIMESTAMP(3),
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "isTestAccount" BOOLEAN NOT NULL DEFAULT false,
    "autoRefreshEnabled" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "connectionError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstagramAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listings" (
    "id" TEXT NOT NULL,
    "seller_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "platform" "Platform" NOT NULL,
    "handle" TEXT,
    "profile_url" TEXT,
    "followers" INTEGER NOT NULL,
    "following" INTEGER,
    "posts_count" INTEGER,
    "engagement_rate" DECIMAL(5,2),
    "avg_likes_per_post" INTEGER,
    "avg_comments_per_post" INTEGER,
    "niche" TEXT,
    "content_category" TEXT,
    "price" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "proof_urls" TEXT[],
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "status" "ListingStatus" NOT NULL DEFAULT 'ACTIVE',
    "sale_status" "SaleStatus" NOT NULL DEFAULT 'AVAILABLE',
    "escrow_id" TEXT,
    "views" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3),
    "sold_at" TIMESTAMP(3),

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_listings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disputes" (
    "id" TEXT NOT NULL,
    "escrow_id" TEXT NOT NULL,
    "opener_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence" TEXT,
    "evidence_urls" TEXT[],
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_by" TEXT,
    "resolution" TEXT,
    "refund_amount" DECIMAL(18,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "disputes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");

-- CreateIndex
CREATE INDEX "SocialFeed_userId_idx" ON "SocialFeed"("userId");

-- CreateIndex
CREATE INDEX "SocialFeed_platform_idx" ON "SocialFeed"("platform");

-- CreateIndex
CREATE UNIQUE INDEX "SocialFeed_userId_platform_platformAccountId_key" ON "SocialFeed"("userId", "platform", "platformAccountId");

-- CreateIndex
CREATE INDEX "FeedMetricsHistory_feedId_recordedAt_idx" ON "FeedMetricsHistory"("feedId", "recordedAt");

-- CreateIndex
CREATE INDEX "Content_userId_idx" ON "Content"("userId");

-- CreateIndex
CREATE INDEX "Content_type_idx" ON "Content"("type");

-- CreateIndex
CREATE INDEX "ScheduledPost_userId_idx" ON "ScheduledPost"("userId");

-- CreateIndex
CREATE INDEX "ScheduledPost_feedId_idx" ON "ScheduledPost"("feedId");

-- CreateIndex
CREATE INDEX "ScheduledPost_scheduledFor_idx" ON "ScheduledPost"("scheduledFor");

-- CreateIndex
CREATE INDEX "ScheduledPost_status_idx" ON "ScheduledPost"("status");

-- CreateIndex
CREATE INDEX "scheduled_posts_new_feed_id_status_idx" ON "scheduled_posts_new"("feed_id", "status");

-- CreateIndex
CREATE INDEX "scheduled_posts_new_scheduled_for_status_idx" ON "scheduled_posts_new"("scheduled_for", "status");

-- CreateIndex
CREATE INDEX "scheduled_posts_new_job_id_idx" ON "scheduled_posts_new"("job_id");

-- CreateIndex
CREATE INDEX "automation_rules_feed_id_enabled_idx" ON "automation_rules"("feed_id", "enabled");

-- CreateIndex
CREATE INDEX "automation_rules_next_run_at_enabled_idx" ON "automation_rules"("next_run_at", "enabled");

-- CreateIndex
CREATE INDEX "automation_actions_rule_id_idx" ON "automation_actions"("rule_id");

-- CreateIndex
CREATE INDEX "automation_actions_feed_id_action_type_idx" ON "automation_actions"("feed_id", "action_type");

-- CreateIndex
CREATE INDEX "automation_actions_status_created_at_idx" ON "automation_actions"("status", "created_at");

-- CreateIndex
CREATE INDEX "automation_actions_job_id_idx" ON "automation_actions"("job_id");

-- CreateIndex
CREATE INDEX "rate_limits_feed_id_idx" ON "rate_limits"("feed_id");

-- CreateIndex
CREATE UNIQUE INDEX "rate_limits_feed_id_action_type_key" ON "rate_limits"("feed_id", "action_type");

-- CreateIndex
CREATE INDEX "job_queue_queue_name_status_scheduled_for_idx" ON "job_queue"("queue_name", "status", "scheduled_for");

-- CreateIndex
CREATE INDEX "job_queue_feed_id_idx" ON "job_queue"("feed_id");

-- CreateIndex
CREATE INDEX "job_queue_status_locked_at_idx" ON "job_queue"("status", "locked_at");

-- CreateIndex
CREATE UNIQUE INDEX "system_config_key_key" ON "system_config"("key");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_key" ON "wallets"("user_id");

-- CreateIndex
CREATE INDEX "wallet_transactions_wallet_id_created_at_idx" ON "wallet_transactions"("wallet_id", "created_at");

-- CreateIndex
CREATE INDEX "wallet_transactions_type_idx" ON "wallet_transactions"("type");

-- CreateIndex
CREATE UNIQUE INDEX "brands_ticker_key" ON "brands"("ticker");

-- CreateIndex
CREATE INDEX "brands_owner_id_idx" ON "brands"("owner_id");

-- CreateIndex
CREATE INDEX "brands_status_market_cap_idx" ON "brands"("status", "market_cap");

-- CreateIndex
CREATE INDEX "brands_volume_24h_idx" ON "brands"("volume_24h");

-- CreateIndex
CREATE INDEX "shareholdings_wallet_id_idx" ON "shareholdings"("wallet_id");

-- CreateIndex
CREATE INDEX "shareholdings_brand_id_idx" ON "shareholdings"("brand_id");

-- CreateIndex
CREATE UNIQUE INDEX "shareholdings_wallet_id_brand_id_key" ON "shareholdings"("wallet_id", "brand_id");

-- CreateIndex
CREATE INDEX "market_orders_wallet_id_status_idx" ON "market_orders"("wallet_id", "status");

-- CreateIndex
CREATE INDEX "market_orders_brand_id_status_idx" ON "market_orders"("brand_id", "status");

-- CreateIndex
CREATE INDEX "market_orders_status_created_at_idx" ON "market_orders"("status", "created_at");

-- CreateIndex
CREATE INDEX "trades_brand_id_executed_at_idx" ON "trades"("brand_id", "executed_at");

-- CreateIndex
CREATE INDEX "trades_order_id_idx" ON "trades"("order_id");

-- CreateIndex
CREATE INDEX "price_history_brand_id_interval_period_start_idx" ON "price_history"("brand_id", "interval", "period_start");

-- CreateIndex
CREATE UNIQUE INDEX "price_history_brand_id_interval_period_start_key" ON "price_history"("brand_id", "interval", "period_start");

-- CreateIndex
CREATE UNIQUE INDEX "market_maker_inventory_brand_id_key" ON "market_maker_inventory"("brand_id");

-- CreateIndex
CREATE UNIQUE INDEX "kyc_submissions_user_id_key" ON "kyc_submissions"("user_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "escrow_transactions_buyer_id_status_idx" ON "escrow_transactions"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "escrow_transactions_seller_id_status_idx" ON "escrow_transactions"("seller_id", "status");

-- CreateIndex
CREATE INDEX "escrow_transactions_status_created_at_idx" ON "escrow_transactions"("status", "created_at");

-- CreateIndex
CREATE INDEX "channel_members_user_id_idx" ON "channel_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "channel_members_channel_id_user_id_key" ON "channel_members"("channel_id", "user_id");

-- CreateIndex
CREATE INDEX "messages_channel_id_created_at_idx" ON "messages"("channel_id", "created_at");

-- CreateIndex
CREATE INDEX "messages_sender_id_idx" ON "messages"("sender_id");

-- CreateIndex
CREATE INDEX "ad_campaigns_user_id_status_idx" ON "ad_campaigns"("user_id", "status");

-- CreateIndex
CREATE INDEX "ad_campaigns_feed_id_idx" ON "ad_campaigns"("feed_id");

-- CreateIndex
CREATE INDEX "ad_items_campaign_id_idx" ON "ad_items"("campaign_id");

-- CreateIndex
CREATE INDEX "competitors_user_id_idx" ON "competitors"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "competitors_user_id_handle_platform_key" ON "competitors"("user_id", "handle", "platform");

-- CreateIndex
CREATE INDEX "InstagramAccount_userId_idx" ON "InstagramAccount"("userId");

-- CreateIndex
CREATE INDEX "InstagramAccount_handle_idx" ON "InstagramAccount"("handle");

-- CreateIndex
CREATE INDEX "InstagramAccount_instagramUserId_idx" ON "InstagramAccount"("instagramUserId");

-- CreateIndex
CREATE UNIQUE INDEX "InstagramAccount_userId_instagramUserId_key" ON "InstagramAccount"("userId", "instagramUserId");

-- CreateIndex
CREATE INDEX "listings_seller_id_status_idx" ON "listings"("seller_id", "status");

-- CreateIndex
CREATE INDEX "listings_platform_status_idx" ON "listings"("platform", "status");

-- CreateIndex
CREATE INDEX "listings_niche_idx" ON "listings"("niche");

-- CreateIndex
CREATE INDEX "listings_created_at_idx" ON "listings"("created_at");

-- CreateIndex
CREATE INDEX "saved_listings_user_id_idx" ON "saved_listings"("user_id");

-- CreateIndex
CREATE INDEX "saved_listings_listing_id_idx" ON "saved_listings"("listing_id");

-- CreateIndex
CREATE UNIQUE INDEX "saved_listings_user_id_listing_id_key" ON "saved_listings"("user_id", "listing_id");

-- CreateIndex
CREATE INDEX "disputes_escrow_id_idx" ON "disputes"("escrow_id");

-- CreateIndex
CREATE INDEX "disputes_opener_id_idx" ON "disputes"("opener_id");

-- CreateIndex
CREATE INDEX "disputes_status_idx" ON "disputes"("status");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialFeed" ADD CONSTRAINT "SocialFeed_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedMetricsHistory" ADD CONSTRAINT "FeedMetricsHistory_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "SocialFeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Content" ADD CONSTRAINT "Content_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledPost" ADD CONSTRAINT "ScheduledPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledPost" ADD CONSTRAINT "ScheduledPost_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_posts_new" ADD CONSTRAINT "scheduled_posts_new_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "SocialFeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_rules" ADD CONSTRAINT "automation_rules_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "SocialFeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_actions" ADD CONSTRAINT "automation_actions_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "SocialFeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_actions" ADD CONSTRAINT "automation_actions_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "automation_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_limits" ADD CONSTRAINT "rate_limits_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "SocialFeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_queue" ADD CONSTRAINT "job_queue_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "SocialFeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shareholdings" ADD CONSTRAINT "shareholdings_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shareholdings" ADD CONSTRAINT "shareholdings_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_orders" ADD CONSTRAINT "market_orders_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_orders" ADD CONSTRAINT "market_orders_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trades" ADD CONSTRAINT "trades_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trades" ADD CONSTRAINT "trades_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "market_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_submissions" ADD CONSTRAINT "kyc_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow_transactions" ADD CONSTRAINT "escrow_transactions_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow_transactions" ADD CONSTRAINT "escrow_transactions_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_members" ADD CONSTRAINT "channel_members_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_members" ADD CONSTRAINT "channel_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_items" ADD CONSTRAINT "ad_items_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "ad_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstagramAccount" ADD CONSTRAINT "InstagramAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_listings" ADD CONSTRAINT "saved_listings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_listings" ADD CONSTRAINT "saved_listings_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opener_id_fkey" FOREIGN KEY ("opener_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

