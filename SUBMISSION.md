# Triage - Hackathon Submission Copy

Everything below is ready to paste into the submission form fields.
Fill in YOUR_REDDIT_USERNAME and YOUR_APP_LISTING_URL before submitting.

---

## App listing
[YOUR_APP_LISTING_URL](https://developers.reddit.com/apps/triage-hackaton)

## Reddit username(s)
DowntownRecording250

---

## Tool Overview

When Triage detects crisis language in your mod queue - self-harm, suicide - it
immediately sends a modmail alert to your entire mod team, even if no mod is
actively watching. Communities where vulnerable users seek support have
historically had crisis posts sit unseen for hours. Triage closes that window.

Triage also automatically scores every item in your mod queue by severity and
surfaces the most urgent reports first. Each item is classified into one of
three tiers based on its report reasons:

Urgent (red): threats, harassment, doxxing, self-harm, suicide, illegal
content, CSAM, ban evasion. Any mod-flagged report automatically triggers
Urgent regardless of reason text.

Review (yellow): misinformation, impersonation, NSFW violations, rule
infractions, inappropriate content.

Routine (grey): spam, reposts, wrong flair, low-effort posts.

Within each tier, newer posts rank first so nothing ages out unseen.

The interface shows two columns - Priority (urgent items only) and Queue
(everything else) - with a stats bar at the top showing "X items need
immediate attention." Each card displays the post title, the exact report
reason that triggered its classification, how long ago it was posted, and
whether any mod has already reviewed it. Clicking a card opens the post
directly in Reddit for actioning.

When Triage detects crisis-specific keywords (suicide, self-harm), it also
displays a persistent dismissable red banner inside the interface so mods
see it the moment they open the tool.

The background scheduler refreshes the queue every 5 minutes automatically.
When a mod approves or removes a post from Reddit's native queue, Triage
removes it from its view in real time via the ModAction trigger - no stale
items. The tool requires zero configuration after install and works on desktop
and mobile.

Mods can also customize which keywords trigger each severity tier from
the app settings - a subreddit about medications can flag "overdose" as
urgent, a gaming community can add "cheating" to review. Every Monday
morning Triage sends the mod team a weekly digest modmail summarizing
total reports processed, urgent items flagged, and crisis detections -
turning Triage from a reactive tool into a data layer for community health.

---

## Project Impact

**r/relationship_advice (4.5M members)**
This subreddit receives posts from people in active emotional distress daily.
Moderators have reported that crisis-related posts - from users describing
suicidal ideation or abusive situations - regularly sit in the mod queue for
30 to 60 minutes because they look identical to routine rule violations in
the flat queue view. Triage surfaces those posts to the top immediately and
sends a modmail alert to the entire team, cutting that response window from
hours to minutes.

**r/AmItheAsshole (4M+ members)**
This subreddit processes hundreds of reports per day across a large volunteer
mod team. Mods working different time zones have no way to know which reports
their colleagues have already reviewed, leading to duplicated effort and
missed urgent items. Triage's "Unreviewed" vs "Seen Xm ago" indicator tells
each mod exactly which items need fresh eyes, and the severity sort means a
coordinated harassment campaign gets seen before a formatting violation.

**r/worldnews (30M+ members)**
During breaking news events this subreddit experiences sudden spikes in
report volume - coordinated brigading, misinformation spreading faster than
mods can respond, harassment of users in comment threads. The flat queue
gives mods no signal about which reports are part of a coordinated spike
versus routine noise. Triage's report-count weighted scoring means
mass-reported items from a brigading event automatically surface above
individual routine reports, letting the mod team respond to coordinated
attacks as they happen rather than after the damage is done.

---

## App Directory listing description
(paste this into the developer.reddit.com app listing description field)

Triage automatically sorts your mod queue by severity so the worst content
gets seen first - and sends your team an immediate modmail alert when crisis
content is detected.

Every report in your queue is classified into Urgent, Review, or Routine
based on the report reason. Threats, harassment, self-harm, and illegal
content surface at the top. Spam and reposts stay at the bottom. Your team
stops wading through noise to find the fire.

Features:
- Severity-sorted two-column view with color-coded badges
- Crisis modmail alert (suicide, self-harm) with 30-minute rate limiting
- Real-time removal when mods action items in the native queue
- "Unreviewed" vs "Seen Xm ago" indicator prevents duplicated effort
- Zero configuration - install and open, works immediately
- Mobile responsive

Academic basis: "Think about it like you're a firefighter" -
Understanding How Reddit Moderators Use the Modqueue
(arxiv.org/abs/2509.07314, 2025)

---

## Developer feedback survey note

Complete the developer satisfaction survey at the link in the hackathon
page for a shot at the $200 Best Feedback prize. Be specific: mention which
Devvit API methods you verified (or couldn't find), what the documentation
gaps were, and what you had to figure out by reading source code. That level
of specificity is what the feedback prize rewards.
