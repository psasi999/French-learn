# Test Coverage Analysis: La vie en français

## Executive Summary

**Current Coverage: 0%**

The codebase contains ~1,600 lines of JavaScript across 9 files with **zero test coverage**. There is no test framework, no test files, and no testing infrastructure.

This document identifies high-impact areas where tests should be prioritized, organized by module and criticality.

---

## Codebase Overview

| Module | Lines | Purpose | Status |
|--------|-------|---------|--------|
| `store.js` | 93 | LocalStorage persistence & progress tracking | No tests |
| `srs.js` | 68 | Spaced Repetition System (Leitner boxes) | No tests |
| `app.js` | 532 | UI views & lesson flow orchestration | No tests |
| `phase1-4.js` | 204 ea. | Course content (60 days) | Static data |
| `audio.js` | 61 | Web Speech API wrapper | No tests |
| `moods.js` | 45 | Mood-based phrase data | Static data |

---

## Priority 1: Store Module (`store.js`)

**Criticality: CRITICAL** — Drives user persistence and streak logic

### Functions Needing Tests

#### 1. `todayStr()` (lines 28–31)
**Risk:** Date formatting bugs break streak tracking and card scheduling
- Test current date formatting (YYYY-MM-DD)
- Test month/day zero-padding (e.g., 2025-01-03, not 2025-1-3)
- Test year boundary conditions (Dec 31 → Jan 1)

#### 2. `daysBetween(a, b)` (lines 32–34)
**Risk:** Off-by-one errors in streak calculations
- Same day returns 0
- Adjacent days return 1
- Test backward dates (b before a)
- Test gaps > 30 days

#### 3. `touchStreak()` (lines 36–46)
**Risk:** Streak resets incorrectly; affects user motivation
- First activity initializes streak to 1
- Consecutive days increment streak
- Gap > 1 day resets to 1
- Multiple touches same day don't double-increment
- Updates `lastActive` and persists

#### 4. `awardOnce(key, amount)` (lines 47–54)
**Risk:** XP awards repeated or skipped
- First call awards XP, returns `amount`
- Duplicate calls return 0 (idempotence)
- Increments `xp` only once
- Calls `touchStreak()`
- Persists changes

#### 5. `completeDay(d)` & `uncompleteDay(d)` (lines 55–65)
**Risk:** Days stuck incomplete; corrupts progress
- `completeDay`: adds day once, no duplicates
- `completeDay`: awards 40 XP bonus (via `awardOnce`)
- `uncompleteDay`: removes day from list
- `uncompleteDay`: idempotent (removing non-existent day is safe)

#### 6. `importData(json)` (lines 69–76)
**Risk:** Invalid backups overwrite state; data loss
- Valid JSON imports successfully
- Missing `completedDays` array throws error
- Null state throws error
- Corrupted JSON throws error
- Import persists to localStorage

#### 7. State Recovery in `load()` (lines 15–24)
**Risk:** Corrupted localStorage silently loses data
- Missing key returns defaults
- Corrupted JSON returns defaults (error handling)
- Partial state merges with defaults (all keys present after load)

### Test Scenarios

```javascript
// Example test structure
describe("LVF_STORE", () => {
  beforeEach(() => {
    // Mock localStorage
    // Reset store state
  });

  describe("todayStr()", () => {
    it("formats dates as YYYY-MM-DD with zero-padding", () => {
      // Mock Date to Jan 3, 2025
      expect(store.todayStr()).toBe("2025-01-03");
    });
  });

  describe("touchStreak()", () => {
    it("initializes streak to 1 on first activity", () => {
      store.touchStreak();
      expect(store.state.streak).toBe(1);
    });

    it("increments streak for consecutive days", () => {
      store.touchStreak(); // 2025-01-03
      // Move to 2025-01-04
      store.touchStreak();
      expect(store.state.streak).toBe(2);
    });

    it("resets streak after 1-day gap", () => {
      store.touchStreak(); // 2025-01-03
      // Move to 2025-01-05 (skip day 4)
      store.touchStreak();
      expect(store.state.streak).toBe(1);
    });
  });

  describe("awardOnce()", () => {
    it("awards XP on first call", () => {
      store.awardOnce("lesson-1", 50);
      expect(store.state.xp).toBe(50);
    });

    it("returns 0 and doesn't award again on duplicate key", () => {
      store.awardOnce("lesson-1", 50);
      const result = store.awardOnce("lesson-1", 50);
      expect(result).toBe(0);
      expect(store.state.xp).toBe(50);
    });
  });

  describe("importData()", () => {
    it("throws on invalid JSON", () => {
      expect(() => store.importData("{invalid")).toThrow();
    });

    it("throws if completedDays is missing", () => {
      expect(() => store.importData('{"xp": 100}')).toThrow();
    });

    it("accepts valid backups", () => {
      const backup = JSON.stringify({
        completedDays: [1, 2, 3],
        xp: 200,
        srs: {},
        xpLog: {},
        lastActive: "2025-01-03",
        streak: 3,
        settings: { voice: "", rate: 0.92 }
      });
      store.importData(backup);
      expect(store.state.completedDays).toEqual([1, 2, 3]);
    });
  });
});
```

---

## Priority 2: SRS Module (`srs.js`)

**Criticality: CRITICAL** — Core learning engine; wrong scheduling breaks retention

### Functions Needing Tests

#### 1. `cardId(day, fr)` (lines 7)
**Risk:** Inconsistent ID generation breaks card lookups
- Deterministic ID format: `"{day}::{fr}"`
- IDs are stable (same inputs = same output)
- Handles special characters in French text

#### 2. `ensureCards(days)` (lines 9–23)
**Risk:** Cards missing or duplicated
- All vocab pairs registered on unlock
- Existing cards not overwritten
- Correct initial box (0) and due date (today)
- Calls `store.save()` only when changed

#### 3. `dueCards()` (lines 25–32)
**Risk:** Wrong cards shown; learning order corrupted
- Returns only cards with `due <= today`
- Sorted by due date (oldest first)
- Within same due date, sorted by day number
- Order stable across calls

#### 4. `grade(card, g)` (lines 41–49)
**Risk:** Card progression logic wrong; retention suffers
- `"again"` resets to box 0
- `"hard"` keeps box unchanged
- `"good"` advances 1 box (capped at max)
- `"easy"` advances 2 boxes (capped at max)
- Due date set correctly: 0-box returns today, others use interval
- Intervals: [0, 1, 3, 7, 14, 30] days

#### 5. `addDays(dateStr, n)` (lines 34–38)
**Risk:** Scheduling drifts; reviews happen on wrong dates
- `"2025-01-03"` + 1 = `"2025-01-04"`
- Handles month/year boundaries (Jan 31 + 1 = Feb 1)
- Leap years handled correctly
- Negative n (past dates) works

#### 6. `quizResult(day, fr, correct)` (lines 52–58)
**Risk:** Quiz feedback not reflected in scheduling
- Correct answer: card grades as `"good"`
- Wrong answer: card grades as `"again"`
- Non-existent card: silently ignored (no crash)

#### 7. `stats()` (lines 60–65)
**Risk:** Progress dashboard shows wrong counts
- `total`: count of all cards
- `due`: count of cards ready to review today
- `mastered`: count in box 4+ (4 = 14-day interval)

### Test Scenarios

```javascript
describe("LVF_SRS", () => {
  beforeEach(() => {
    // Reset store
    // Clear SRS state
  });

  describe("grade()", () => {
    it("resets card to box 0 on 'again'", () => {
      const card = { box: 3, due: "2025-01-03", d: 1, fr: "test", en: "test" };
      srs.grade(card, "again");
      expect(card.box).toBe(0);
      expect(card.due).toBe("2025-01-03"); // today
    });

    it("advances 1 box on 'good'", () => {
      const card = { box: 2, due: "2025-01-03", d: 1, fr: "test", en: "test" };
      srs.grade(card, "good");
      expect(card.box).toBe(3);
      // Due should be 7 days from today (interval[3] = 7)
      expect(card.due).toBe("2025-01-10");
    });

    it("caps box at max (5)", () => {
      const card = { box: 4, due: "2025-01-03", d: 1, fr: "test", en: "test" };
      srs.grade(card, "easy");
      expect(card.box).toBe(5); // not 6
    });
  });

  describe("dueCards()", () => {
    it("returns cards due today or earlier, sorted by due date then day", () => {
      // Setup: 3 cards with different due dates
      const today = "2025-01-05";
      // Cards: due 01-03, 01-05, 01-10 (last not due)
      // Expected order: 01-03 (day 5), 01-03 (day 2), 01-05
      
      const due = srs.dueCards();
      expect(due.length).toBe(2);
      expect(due[0].due).toBe("2025-01-03");
      expect(due[1].due).toBe("2025-01-05");
    });

    it("excludes future cards", () => {
      // Today: 2025-01-05
      // Card due 2025-01-10 should not appear
      const due = srs.dueCards();
      expect(due.every(c => c.due <= "2025-01-05")).toBe(true);
    });
  });

  describe("addDays()", () => {
    it("handles year boundary", () => {
      const result = srs.addDays("2024-12-31", 1);
      expect(result).toBe("2025-01-01");
    });

    it("handles leap years", () => {
      // 2024 is a leap year
      const result = srs.addDays("2024-02-28", 1);
      expect(result).toBe("2024-02-29");
    });
  });

  describe("quizResult()", () => {
    it("grades correct answers as 'good'", () => {
      // Setup a card, call quizResult with correct=true
      // Verify card.box incremented
    });

    it("grades wrong answers as 'again'", () => {
      // Setup a card, call quizResult with correct=false
      // Verify card.box reset to 0
    });
  });
});
```

---

## Priority 3: App Module (`app.js`)

**Criticality: HIGH** — UI logic affects learning progression

### Functions Needing Tests

#### 1. `levelFor(xp)` (lines 28)
**Risk:** Wrong level displayed; demotivates users
- Level boundaries: 0, 150, 400, 800, 1400, 2200 XP
- Returns lowest tier at XP threshold or below
- Edge cases: 0 XP, exact boundary, max

#### 2. `nextLevel(xp)` (lines 29)
**Risk:** "Next level" display incorrect
- Returns next tier if one exists
- Returns null at max level (Ambassadeur)

#### 3. `nextDayNum()` (lines 30)
**Risk:** Day sequencing broken; users skip content
- Returns first incomplete day (1–60)
- Returns 60 if all completed
- Respects day unlock order

#### 4. `isUnlocked(n)` (lines 32)
**Risk:** Day unlock logic broken; lessons accessible out of sequence
- Day `n` unlocked if `n <= nextDayNum()`
- Day 1 always unlocked

#### 5. `esc(s)` (lines 25)
**Risk:** XSS vulnerability in user-facing text
- Escapes `&` → `&amp;`
- Escapes `<` → `&lt;`
- Escapes `>` → `&gt;`
- Escapes `"` → `&quot;`

### Test Scenarios

```javascript
describe("LVF App logic", () => {
  describe("levelFor()", () => {
    it("returns Débutant for 0 XP", () => {
      const level = levelFor(0);
      expect(level.name).toBe("Débutant(e)");
    });

    it("returns Ambassadeur for 2200+ XP", () => {
      const level = levelFor(3000);
      expect(level.name).toBe("Ambassadeur(rice)");
    });

    it("returns correct level at boundary", () => {
      const level = levelFor(400);
      expect(level.name).toBe("Habitué(e)");
    });
  });

  describe("nextLevel()", () => {
    it("returns next level when not at max", () => {
      const next = nextLevel(150);
      expect(next.name).toBe("Habitué(e)");
      expect(next.min).toBe(400);
    });

    it("returns null at max level", () => {
      const next = nextLevel(2200);
      expect(next).toBeNull();
    });
  });

  describe("esc()", () => {
    it("prevents XSS with script tags", () => {
      const result = esc("<script>alert('xss')</script>");
      expect(result).toBe("&lt;script&gt;alert('xss')&lt;/script&gt;");
    });

    it("escapes quotes in attributes", () => {
      const result = esc('href="javascript:alert()"');
      expect(result).toBe('href=&quot;javascript:alert()&quot;');
    });
  });

  describe("nextDayNum()", () => {
    it("returns 1 when no days completed", () => {
      // Reset completed days
      expect(nextDayNum()).toBe(1);
    });

    it("returns next incomplete day", () => {
      store.completeDay(1);
      store.completeDay(2);
      expect(nextDayNum()).toBe(3);
    });

    it("returns 60 when all completed", () => {
      // Complete all 60 days
      for (let i = 1; i <= 60; i++) {
        store.completeDay(i);
      }
      expect(nextDayNum()).toBe(60);
    });
  });
});
```

---

## Priority 4: Audio Module (`audio.js`)

**Criticality: MEDIUM** — Enhances learning; failures degrade gracefully

### Functions Needing Tests

#### 1. `pickVoice()` (lines 17–27)
**Risk:** Wrong voice selected; poor audio experience
- Prefers configured voice if available
- Falls back to France French (fr-FR)
- Falls back to first available French voice
- Returns null if no French voices

#### 2. `speak(text)` (lines 29–41)
**Risk:** Audio fails silently
- Returns false if Web Speech API unavailable
- Returns false on exception
- Sets correct language (fr-FR)
- Sets correct rate from settings
- Cancels previous speech before starting new

#### 3. `speakLines(lines, i)` (lines 43–54)
**Risk:** Dialogue playback stutters or stalls
- Plays lines sequentially
- 350ms pause between lines
- Respects Web Speech API availability
- Stops at end of array

### Test Scenarios

```javascript
describe("LVF_AUDIO", () => {
  describe("pickVoice()", () => {
    it("returns configured voice if available", () => {
      // Mock voices with preferred one available
      const voice = audio.pickVoice();
      expect(voice.name).toBe(store.state.settings.voice);
    });

    it("falls back to fr-FR voice", () => {
      // Mock no preferred voice, but fr-FR exists
      const voice = audio.pickVoice();
      expect(voice.lang.toLowerCase()).toBe("fr-fr");
    });

    it("returns null if no French voices", () => {
      // Mock no French voices
      const voice = audio.pickVoice();
      expect(voice).toBeNull();
    });
  });

  describe("speak()", () => {
    it("returns false if Web Speech API unavailable", () => {
      // Mock window.speechSynthesis = undefined
      const result = audio.speak("Bonjour");
      expect(result).toBe(false);
    });

    it("sets correct language and rate", () => {
      // Mock speechSynthesis
      audio.speak("Bonjour");
      // Verify SpeechSynthesisUtterance created with lang: "fr-FR"
      // Verify rate matches settings
    });
  });
});
```

---

## Priority 5: Integration & End-to-End Tests

**Criticality: MEDIUM** — Catches workflow regressions

### Workflows to Test

1. **New User Onboarding**
   - Day 1 unlocked, day 2 locked
   - No streak initially
   - First lesson award XP correctly

2. **Daily Lesson Flow**
   - Warm-up shows due cards
   - Completing lesson awards XP
   - Next day unlocks after completion

3. **Spaced Repetition Cycle**
   - New cards due today
   - Grading "good" schedules card 1 day ahead
   - Grading "easy" schedules card 3 days ahead

4. **Streak Persistence**
   - Two consecutive days increment streak
   - Day gap resets streak
   - Streak survives page reload

5. **Export/Import**
   - Export captures all state
   - Import on different browser restores state
   - Invalid import safely fails

---

## Testing Infrastructure Recommendations

### Framework Choice
**Recommend:** Jest + jsdom
- No build step needed (runs plain JS)
- jsdom handles DOM mocking
- localStorage mock built-in
- Snapshot testing for large objects (state)

### Setup

```json
// package.json
{
  "devDependencies": {
    "jest": "^29.0.0"
  },
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage"
  }
}
```

### File Structure
```
tests/
├── store.test.js       (20–30 tests)
├── srs.test.js         (25–35 tests)
├── app.test.js         (15–20 tests)
├── audio.test.js       (10–15 tests)
├── integration.test.js (8–10 tests)
└── setup.js            (mocks & fixtures)
```

---

## Implementation Roadmap

### Phase 1 (Foundation) — Week 1
- [ ] Set up Jest + jsdom
- [ ] Mock store.js dependencies (localStorage, Date)
- [ ] Write store.js tests (40 tests, ~90% coverage)
- **Expected coverage:** 10–15% overall

### Phase 2 (Engine) — Week 2
- [ ] Write srs.js tests (30 tests, ~95% coverage)
- [ ] Add store + srs integration tests
- **Expected coverage:** 20–25% overall

### Phase 3 (UI Logic) — Week 3
- [ ] Write app.js tests (20 tests, ~60% coverage — DOM is hard)
- [ ] Write audio.js tests (12 tests, ~80% coverage)
- **Expected coverage:** 30–35% overall

### Phase 4 (Integration) — Week 4
- [ ] Write workflow tests (10 tests)
- [ ] Add edge-case regression tests
- [ ] Aim for 40–50% coverage (DOM-heavy app.js limits upside)

### Phase 5 (Maintenance) — Ongoing
- [ ] Require tests for all new features
- [ ] Maintain coverage above 35%

---

## Expected Coverage Targets

| Module | Current | Target | Realism |
|--------|---------|--------|---------|
| store.js | 0% | 90% | ✓ Highly testable |
| srs.js | 0% | 95% | ✓ Pure functions |
| audio.js | 0% | 80% | ⚠ Mocks needed |
| app.js | 0% | 60% | ⚠ DOM-heavy; harder to unit-test |
| Overall | 0% | **40–50%** | ✓ Achievable |

---

## High-Impact Quick Wins

1. **store.js streak logic** (2–3 hours)
   - Tests would catch the most user-facing bugs
   - Pure functions; no dependencies

2. **srs.js grading** (2–3 hours)
   - Critical for learning outcomes
   - Well-defined behavior

3. **app.js XP thresholds** (1–2 hours)
   - Simple math; easy to verify
   - Quick morale boost to test count

---

## Known Challenges

1. **Date/Time Testing**
   - Tests depend on `new Date()` behavior
   - Solution: Mock `Date` constructor and `store.todayStr()`

2. **localStorage Mocking**
   - Tests need isolated storage
   - Solution: Jest's `jest.mock('storage')` or manual mock

3. **Web Speech API**
   - Browser-only; no Node.js equivalent
   - Solution: Mock `window.speechSynthesis`

4. **DOM Testing**
   - app.js creates & queries live DOM
   - Solution: Use jsdom + snapshot testing for render functions

---

## Success Criteria

✓ All Priority 1–2 modules tested (store.js, srs.js)  
✓ 90%+ line coverage for testable functions  
✓ Integration tests pass for main workflows  
✓ No regressions in existing features  
✓ New features include tests before merge  
