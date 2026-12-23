//! Calendar months in UTC, so "every month on the 31st" means what people expect.
//! Date conversion follows Howard Hinnant's public-domain `days_from_civil` / `civil_from_days`, for dates after 1970.

pub const DAY: u64 = 86_400;
/// 1 January 2200. Keeps all later arithmetic far from overflow.
pub const MAX_TIME: u64 = 7_258_118_400;

pub fn add_months(time: u64, months: u32) -> u64 {
    let (y, m, d) = civil(time / DAY);
    let total = y * 12 + (m - 1) + months as u64;
    let (y, m) = (total / 12, total % 12 + 1);
    days(y, m, d.min(month_len(y, m))) * DAY + time % DAY
}

fn month_len(y: u64, m: u64) -> u64 {
    match m {
        4 | 6 | 9 | 11 => 30,
        2 if y % 4 == 0 && (y % 100 != 0 || y % 400 == 0) => 29,
        2 => 28,
        _ => 31,
    }
}

fn days(y: u64, m: u64, d: u64) -> u64 {
    let y = if m <= 2 { y - 1 } else { y };
    let (era, yoe) = (y / 400, y % 400);
    let doy = (153 * ((m + 9) % 12) + 2) / 5 + d - 1;
    era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468
}

fn civil(days: u64) -> (u64, u64, u64) {
    let z = days + 719_468;
    let (era, doe) = (z / 146_097, z % 146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + (m <= 2) as u64, m, doy - (153 * mp + 2) / 5 + 1)
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn every_day_until_2200_round_trips() {
        for d in 0..MAX_TIME / DAY {
            let (y, m, day) = civil(d);
            assert!(day >= 1 && day <= month_len(y, m));
            assert_eq!(days(y, m, day), d);
        }
    }

    #[test]
    fn the_31st_uses_the_last_day_of_short_months_and_comes_back() {
        let jan31_2027 = 1_801_389_600; // 2027-01-31 10:00 UTC
        assert_eq!(add_months(jan31_2027, 0), jan31_2027);
        assert_eq!(add_months(jan31_2027, 1), 1_803_808_800); // 2027-02-28 10:00
        assert_eq!(add_months(jan31_2027, 2), 1_806_487_200); // 2027-03-31 10:00
        assert_eq!(add_months(jan31_2027, 13), 1_835_431_200); // 2028-02-29 10:00, leap year
    }
}
