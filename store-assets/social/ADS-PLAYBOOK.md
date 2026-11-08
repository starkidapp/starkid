# StarBo — Paid Advertising Playbook

Companion to `README.md` (organic page setup). This file covers **paid ads**: where to advertise, budget, targeting, ad copy and creatives.

Creatives: `ads/` (regenerate with `node store-assets/generate-ad-creatives.js`).

| Size | Files | Use for |
| --- | --- | --- |
| 1080×1350 (4:5) | `ads/*-feed-1080x1350.png` | Facebook/Instagram feed, Pinterest |
| 1080×1080 (1:1) | `ads/*-square-1080x1080.png` | Meta, Google App Campaigns, X |
| 1200×628 | `ads/*-landscape-1200x628.png` | Google App Campaigns, Facebook right column |
| 1080×1920 (9:16) | `../screenshots/png/android-phone/*.png` | Stories, Reels, TikTok (image ads) |
| Video 9:16 | `videos/*.mp4`, `starbo-cartoon-1080x1920.mp4` | Reels, TikTok, YouTube Shorts, App Campaigns |

Five angles (test them against each other):
1. **No nagging**: "Chores done. Zero nagging."
2. **Kids ask**: "Now my kids ask for their chores"
3. **Parent control**: "You set the tasks. They earn the stars."
4. **Siblings**: "Siblings competing to do MORE chores?"
5. **Routines**: "Morning & bedtime routines, sorted"

---

## 0 · Ground rules (read first)

- **Advertise to parents only.** Age targeting 25–54. Never target children or place ads in kids' content. StarBo's store listing is 18+ (parents), so the ads must match.
- **Keep the privacy promise.** Your App Store / Play listings say *no analytics, no tracking, no third-party sharing*. **Do not add the Facebook, TikTok, AppsFlyer or similar SDKs** to measure ads. If you add one later, you must update the privacy labels and Data Safety form first.
- So we measure with tools that need **no SDK**:
  - **Apple Ads** and **Google App Campaigns** count installs automatically.
  - Facebook/Instagram/TikTok: measure with **store campaign links** (below) + store dashboards.
- **No real children** in ads (faces, names, voices) without written parental consent. The creatives here use the app's demo data only.
- **No claims you can't prove** ("#1 app", "used by 10,000 families", "clinically proven").

## 1 · Tracking links (set these up before spending)

**Google Play:** add a UTM referrer per channel. Installs then show in Play Console → *Statistics / Acquisition reports*.
```
https://play.google.com/store/apps/details?id=com.mi.bstar&referrer=utm_source%3Dfacebook%26utm_medium%3Dpaid%26utm_campaign%3Dlaunch
https://play.google.com/store/apps/details?id=com.mi.bstar&referrer=utm_source%3Dtiktok%26utm_medium%3Dpaid%26utm_campaign%3Dlaunch
https://play.google.com/store/apps/details?id=com.mi.bstar&referrer=utm_source%3Dinstagram_bio%26utm_medium%3Dorganic
```

**App Store:** App Store Connect → *Analytics → Acquisition → Campaigns → Generate a campaign link*. Create one per channel (provider token + campaign name `facebook-launch`, `tiktok-launch`, …). Results show under *Sources*.

Keep a simple spreadsheet each week: spend, clicks, installs (from store dashboards), **cost per install (CPI) = spend ÷ installs**.

## 2 · Where to spend: recommended order

| Priority | Channel | Why | Start budget |
| --- | --- | --- | --- |
| 1 | **Apple Ads** (App Store search) | Catches parents already searching "chore chart". Highest intent, installs tracked without SDK | $5–10/day |
| 2 | **Google App Campaigns** (Android) | Runs across Play Store, Search, YouTube, Discover. Installs tracked automatically | $10/day |
| 3 | **Meta (Facebook + Instagram)** | Best for reaching parents by interest; good for awareness | $5–10/day |
| 4 | TikTok / Pinterest | Only after an organic video does well. Boost the posts that already work | $5/day |

**Starter budget:** ~$20–30/day total for **2 weeks**, then move money to the channel with the lowest CPI and turn off the rest.

**Cheap markets for an Arabic + English app:** Egypt, Morocco, Jordan, and India (English) have low CPIs. Saudi Arabia, UAE, Kuwait and Qatar cost more, but parents there are more valuable users. Run Gulf and US/UK/Canada/Australia as **separate campaigns** so one doesn't eat the other's budget.

---

## 3 · Apple Ads (App Store search ads)

Sign up at **ads.apple.com** with the Apple ID that owns the app. Choose **Apple Ads Advanced** (you control keywords).

Create **3 campaigns**, each with its own budget:

1. **Brand:** keywords `starbo`, `star bo`, `starbo app`. Cheap protection.
2. **Category (exact match):**
   `chore chart`, `chore app`, `chores for kids`, `kids chore chart`, `reward chart`, `reward chart for kids`, `kids rewards`, `kids routine`, `routine chart`, `kids tasks`, `star chart`, `behavior chart`, `good habits kids`, `family chores`
   Arabic (for Gulf / Egypt): `مهام الاطفال`, `مكافآت الاطفال`, `جدول المهام`, `روتين الاطفال`
3. **Discovery (broad match + Search Match ON):** a few seed keywords. Check *Search terms* weekly and move good ones into campaign 2 and bad ones into **negative keywords** (`chore jobs`, `pay`, `allowance bank`, etc. if irrelevant).

Settings: Ages **18+** (or leave as "all" for adults; never target minors). Start bids ~$0.80–1.50 max CPT in the US, lower elsewhere.

## 4 · Google App Campaigns (Android)

**ads.google.com** → New campaign → Goal *App promotion* → *App installs* → Android → search `com.mi.bstar`. Link Google Ads to Play Console when asked.

- Bidding: **Target cost per install**. Start around 1.5× what you're willing to pay (e.g. $1.50 US, $0.30–0.50 Egypt/India). Lower it once installs flow.
- Languages: create one campaign **English** and one **Arabic**.
- Don't change the campaign much for the first **7 days** (learning period).

**Headlines (max 30 chars, add all):**
```
Chores done. Zero nagging.
Turn tasks into stars ⭐
Kids chore chart app
Reward chart for kids
Make routines fun
Free family chore app
Kids earn stars for chores
```
**Descriptions (max 90 chars):**
```
Parents set tasks, kids tick them off, earn stars and climb the family leaderboard.
Morning & bedtime routines made fun. Free on Android, in English & Arabic.
A PIN-protected parent dashboard keeps you in control of tasks, bonuses and stars.
Siblings compete to do MORE chores with a friendly monthly family leaderboard.
```
**Arabic headlines:**
```
حوّل المهام إلى نجوم ⭐
تطبيق مهام الأطفال
روتين يومي ممتع للأطفال
مكافآت للأطفال مجاناً
```
**Arabic descriptions:**
```
الوالدان يضيفان المهام، والأطفال يكسبون النجوم ويتنافسون في لوحة الصدارة العائلية.
روتين الصباح والنوم أصبح ممتعاً. مجاني بالعربية والإنجليزية.
```
**Images:** all `ads/*-landscape-1200x628.png` + `ads/*-square-1080x1080.png`.
**Videos:** upload `videos/*.mp4` to an unlisted YouTube channel and add the links (vertical videos give access to YouTube Shorts placements).

## 5 · Meta (Facebook + Instagram)

Requires the Facebook Page + Instagram account from `README.md`. Go to **business.facebook.com → Ads Manager**.

**Campaign:** objective **Traffic** (destination: the store links from section 1). Use *App promotion* only if you later add the Meta SDK, which would break the privacy promise above.

**Ad set:**
- Locations: start with one country group (e.g. US+UK+CA+AU, or Gulf, or Egypt).
- Age **25–50**, all genders (mums respond strongly; test a women-only ad set later).
- Audience: **Advantage+ audience** with these suggestions: *Parenting*, *Parents (children 3–12)* if available, *Motherhood*, *Fatherhood*, *Montessori*, *Family*, *Toddler/preschool* interests.
- Placements: Advantage+ placements (automatic).
- Budget: $5–10/day per ad set. Use **1 ad set with 3–5 ads** so Meta finds the winner.
- Mark the ad as *not* a special ad category. In Ads Manager, if asked whether the ad is **directed at children**, answer truthfully: it is directed at parents.

**Ads:** one per angle. Use `*-feed-1080x1350.png` for feed and the matching `android-phone/*.png` for Stories/Reels (Meta lets you set per-placement images). Add 1–2 videos from `videos/`.

**Primary text (pick one per ad):**

> **No nagging:** Tired of asking 10 times? 😅 With StarBo, kids tick off their own chores and earn stars for every task. Parents set it up in 2 minutes. Free on iPhone & Android ⭐

> **Kids ask:** "Mum, what tasks do I have today?" ⭐ StarBo turns brushing teeth, homework and tidying up into a star game kids actually want to play. Free, no ads, no in-app purchases.

> **Parent control:** You choose the tasks and the star values. They do the work and collect the stars. 🏆 PIN-protected parent dashboard, bonuses, and a monthly family leaderboard. Free.

> **Siblings:** Plot twist: your kids are now competing to do MORE chores 😂 StarBo's family leaderboard turns routines into friendly competition. Free on iOS & Android.

> **Routines:** Morning chaos → morning routine ☀️ Brush teeth ⭐ Make bed ⭐ Get dressed ⭐ Kids earn stars, you get peace. Free StarBo app, in English & العربية.

**Headline (under the image, ~27 chars):** `Free chore & reward app` · `Turn chores into stars ⭐` · `Kids love earning stars`
**Button:** *Download* (or *Learn more*).

**Arabic ad text:**
> تعبت من التذكير كل يوم؟ 😅 مع ستاربو، يُنهي الأطفال مهامهم بأنفسهم ويكسبون نجمة على كل مهمة ⭐ الوالدان يتحكمان بكل شيء من لوحة محمية برمز. مجاني على iPhone و Android.

**Selling points for every ad:** free · no ads · no in-app purchases · no account tracking · English & Arabic. Parents care about these, so say them.

## 6 · TikTok & Pinterest

- **TikTok:** post organically first (scripts in `video-scripts.md`). When a video passes ~2× your average views, **Promote** it in the TikTok app ($5–20, audience: custom, age 25–44, interest *Parenting / Family*), destination = store link with the `tiktok` campaign link. TikTok Ads Manager app campaigns need their SDK, so avoid them.
- **Pinterest:** Promote the `*-feed-1080x1350.png` pins, keywords `chore chart`, `kids routine`, `reward chart`. Pinterest is mostly mums planning routines and converts well for this kind of app.

---

## 7 · Two-week test plan

| Day | Action |
| --- | --- |
| 1 | Create tracking links (section 1). Set up Apple Ads + Google App Campaign. |
| 2 | Launch Meta Traffic campaign with all 5 angles. |
| 3–7 | **Don't touch.** Note spend + installs daily. |
| 8 | Meta: pause ads with CTR < 0.8% after 1,000+ impressions. Apple Ads: add good search terms, add negatives. |
| 9–14 | Keep the winners. Make 2 new variations of the best angle (new headline, or the same angle as a video). |
| 15 | Compare **CPI per channel**. Move budget to the best one and pause the weakest. |

**Rough benchmarks (kids/family utility app):** CTR 1–2% on Meta is good. CPI under $1.50 (US) or under $0.40 (Egypt/India) is good. Store page → install conversion above 30% means your screenshots are working. If it's below 20%, improve the store page before spending more on ads.

## 8 · Free boosts to run alongside ads

- Ask happy parents (friends, family, school groups) for **store ratings**. Ratings lift ad conversion more than anything else.
- Post in parenting Facebook groups / local mum groups (where allowed).
- Reach out to small **parenting / Montessori creators** (5k–50k followers) and offer a shout-out swap or a small fee for an honest review video. Require the #ad label.
- Submit to "app of the day" / parenting app review blogs.
- Arabic-speaking parenting communities in Gulf/Egypt have less competition, so post the Arabic content there.
