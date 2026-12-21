const HOUR_SECONDS = 3600;
const DAY_SECONDS = 86400;
// Asia/Jakarta (WIB) is UTC+7 all year round and has no daylight saving time.
const WIB_OFFSET_SECONDS = 7 * HOUR_SECONDS;
// Matches statHourlyKeepDay in uptime-calculator.js.
const HOURLY_RETENTION_SECONDS = 30 * DAY_SECONDS;

/**
 * Truncate a unix timestamp (seconds) to the start of its UTC hour.
 * @param {number} unixSeconds Unix timestamp in seconds
 * @returns {number} Hour-aligned unix timestamp
 */
function floorToHour(unixSeconds) {
    return Math.floor(unixSeconds / HOUR_SECONDS) * HOUR_SECONDS;
}

/**
 * Truncate a unix timestamp (seconds) to the start of its UTC day.
 * @param {number} unixSeconds Unix timestamp in seconds
 * @returns {number} Day-aligned unix timestamp
 */
function floorToDay(unixSeconds) {
    return Math.floor(unixSeconds / DAY_SECONDS) * DAY_SECONDS;
}

/**
 * Convert a WIB (Asia/Jakarta) calendar month to unix second boundaries.
 * The returned range is [startUnix, endUnix) so that 00:00 WIB on day 1 of the
 * requested month belongs to the new month, not the previous one.
 * @param {number} year Calendar year
 * @param {number} month Calendar month (1-12)
 * @returns {{ startUnix: number, endUnix: number }} Unix timestamps in seconds
 */
function getWibMonthRange(year, month) {
    const startUnix = Math.floor(Date.UTC(year, month - 1, 1) / 1000) - WIB_OFFSET_SECONDS;
    const endUnix = Math.floor(Date.UTC(year, month, 1) / 1000) - WIB_OFFSET_SECONDS;
    return { startUnix, endUnix };
}

/**
 * Choose which stat tables cover the requested range.
 *
 * Bucket priorities:
 * - stat_hourly for the current UTC day and for the partial UTC days at the
 *   WIB month boundaries (00:00 WIB is 17:00 UTC, so it is always hour-aligned).
 *   Hourly buckets are retained for 30 days and are written on every beat.
 * - stat_daily for full UTC days that are already over (retained for a year).
 * - stat_daily as the fallback for boundary days whose hourly buckets have
 *   already been pruned (months older than the 30-day hourly retention).
 * @param {number} startUnix Start of range (unix seconds, inclusive)
 * @param {number} endUnix End of range (unix seconds, exclusive)
 * @param {number} nowUnix Current unix timestamp in seconds
 * @returns {{ dailyTimestamps: number[], hourlyRanges: Array<[number, number]> }} Query plan
 */
function buildSlaQueryPlan(startUnix, endUnix, nowUnix = Math.floor(Date.now() / 1000)) {
    const hourlyAvailableFrom = floorToHour(nowUnix) - HOURLY_RETENTION_SECONDS;
    const currentDayStart = floorToDay(nowUnix);
    // Days after "now" have no data yet; never query their future buckets.
    const effectiveEndUnix = Math.min(endUnix, nowUnix);
    const dailyTimestamps = [];
    const hourlyRanges = [];

    if (effectiveEndUnix <= startUnix) {
        return { dailyTimestamps, hourlyRanges };
    }

    for (let day = floorToDay(startUnix); day < effectiveEndUnix; day += DAY_SECONDS) {
        const segmentStart = Math.max(day, startUnix);
        const segmentEnd = Math.min(day + DAY_SECONDS, effectiveEndUnix);
        const isFullDay = segmentStart === day && segmentEnd === day + DAY_SECONDS;
        const isCurrentDay = day === currentDayStart;

        if (isFullDay && !isCurrentDay) {
            dailyTimestamps.push(day);
        } else if (segmentStart >= hourlyAvailableFrom) {
            hourlyRanges.push([segmentStart, segmentEnd]);
        } else {
            // Hourly buckets for this day are already pruned; fall back to the UTC daily bucket.
            // Partial boundary days are approximated by their whole UTC day, which can only
            // happen for months entirely older than the hourly retention window.
            dailyTimestamps.push(day);
        }
    }

    // A UTC day must only be counted once. If a fallback boundary day already landed in
    // dailyTimestamps, drop any hourly range overlapping it (set membership, no duplicates).
    // @param {number} start Segment start (unix seconds)
    // @param {number} end Segment end (unix seconds)
    // @returns {boolean} Whether the segment is already covered by a daily bucket
    const isCoveredByDaily = (start, end) => {
        const dayStart = floorToDay(start);
        return dailyTimestamps.includes(dayStart) && end <= dayStart + DAY_SECONDS;
    };
    const dedupedHourly = hourlyRanges.filter(([start, end]) => !isCoveredByDaily(start, end));

    const mergedRanges = [];
    for (const range of dedupedHourly) {
        const previous = mergedRanges[mergedRanges.length - 1];
        if (previous && previous[1] === range[0]) {
            previous[1] = range[1];
        } else {
            mergedRanges.push(range);
        }
    }

    return { dailyTimestamps, hourlyRanges: mergedRanges };
}

module.exports = {
    DAY_SECONDS,
    HOUR_SECONDS,
    HOURLY_RETENTION_SECONDS,
    WIB_OFFSET_SECONDS,
    floorToDay,
    floorToHour,
    getWibMonthRange,
    buildSlaQueryPlan,
};
