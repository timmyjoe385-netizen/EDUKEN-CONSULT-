import { test, expect } from '@playwright/test';

const questionRows = (prefix, subject, count = 40, questionText = 'Practice question?', options = { A: 'A', B: 'B', C: 'C', D: 'D' }) =>
  Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index + 1}`, subject, question_text: questionText, options: typeof options === 'function' ? options(index) : options }));
const attemptRows = (prefix, subject, count = 20, prompt = 'Practice question?', options = ['A', 'B', 'C', 'D']) =>
  Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index + 1}`, subject, prompt, options: typeof options === 'function' ? options(index) : options }));
const reviewRows = (prefix, subject, count = 20, prompt = 'Practice question?', options = ['A', 'B', 'C', 'D'], correctOption = 'A', explanation = 'Explanation.') =>
  Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index + 1}`, subject, prompt, options: typeof options === 'function' ? options(index) : options, correctOption, explanation }));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('eduken_auth_session', JSON.stringify({
      access_token: 'playwright-student-session',
      refresh_token: 'playwright-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'playwright-student-id', is_anonymous: false, email: 'student@example.test', app_metadata: { provider: 'google' }, identities: [{ provider: 'google' }] },
    }));
  });
  await page.route('**/api/cbt/student-profile', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ profile: { username: 'PlaywrightStudent', created_at: '2026-11-20T00:00:00.000Z' } }),
  }));
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: questionRows('default-question', 'Use of English') }),
  }));
  await page.route('**/functions/v1/cbt-question-counts', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ counts: {
      'Use of English': 50, Mathematics: 50, Biology: 39, Chemistry: 19, Physics: 40,
      Government: 50, Economics: 0, 'Literature in English': 40,
      'Christian Religious Studies': 50, Commerce: 50, 'Principles of Accounts': 50,
    } }),
  }));
});

test('signed-in student streak bar renders saved goal and stays pinned below the CBT header on desktop and mobile', async ({ page }) => {
  await page.route('**/api/cbt/study-goals', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ progress: {
      target_questions: 20,
      today_questions: 8,
      today_goal_met: false,
      current_streak: 4,
      longest_streak: 7,
    } }),
  }));

  for (const { width, expectedTop } of [{ width: 1280, expectedTop: 72 }, { width: 390, expectedTop: 62 }]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/cbt', { waitUntil: 'domcontentloaded' });

    const bar = page.getByRole('complementary', { name: 'Your study streak' });
    await expect(bar).toBeVisible();
    await expect(bar.locator('.student-streak-bar-identity strong')).toHaveText('4');
    await expect(bar).toContainText('8 / 20 questions today');
    await expect(bar).toContainText('Keep going to protect your streak');

    const initialStyle = await bar.evaluate(element => ({
      position: getComputedStyle(element).position,
      top: getComputedStyle(element).top,
    }));
    expect(initialStyle).toEqual({ position: 'sticky', top: `${expectedTop}px` });

    await page.evaluate(() => window.scrollTo(0, 800));
    await expect.poll(() => bar.evaluate(element => Math.round(element.getBoundingClientRect().top))).toBe(expectedTop);
    const [barBounds, headerBottom] = await Promise.all([
      bar.boundingBox(),
      page.locator('.cbt-topbar').evaluate(element => element.getBoundingClientRect().bottom),
    ]);
    expect(barBounds).not.toBeNull();
    expect(Math.round(barBounds.y)).toBeGreaterThanOrEqual(Math.round(headerBottom) - 1);
  }
});

test('CBT practice sizes follow exact published counts for the selected subject', async ({ page }) => {
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const selector = page.locator('#cbt-practice-count');
  await expect(selector).toHaveAttribute('data-counts-ready', 'true');
  await expect(selector.locator('option').evaluateAll(options => options.map(option => option.value))).resolves.toEqual(['40', '50']);
  await page.locator('#cbt-subject-select').selectOption('Biology');
  await expect(selector).toHaveValue('');
  await expect(selector.locator('option').evaluateAll(options => options.map(option => option.value))).resolves.toEqual(['']);
  await expect(page.getByText(/at least 40 are required before subject practice can start/i)).toBeVisible();
  await expect(page.locator('.cbt-subject-picker button.cbt-primary-button')).toBeDisabled();
  await page.locator('#cbt-subject-select').selectOption('Physics');
  await expect(selector).toHaveValue('40');
  await expect(selector.locator('option').evaluateAll(options => options.map(option => option.value))).resolves.toEqual(['40']);
  await page.locator('#cbt-subject-select').selectOption('Chemistry');
  await expect(selector).toHaveValue('');
  await expect(selector.locator('option').evaluateAll(options => options.map(option => option.value))).resolves.toEqual(['']);
});

test('Daily Practice is fixed at 20 questions and Daily Challenge is fixed at 30 as separate activities', async ({ page }) => {
  let startPayload;
  await page.route('**/api/cbt/start*', async route => {
    startPayload = route.request().postDataJSON();
    const count = Number(startPayload.questionCount);
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        attemptToken: 'daily-practice-attempt-token',
        durationSeconds: count * 40,
        expiresAt: new Date(Date.now() + count * 40_000 + 15_000).toISOString(),
        questions: questionRows('daily-practice', 'Use of English', count).map(row => ({
          id: row.id, subject: row.subject, prompt: row.question_text,
          options: ['A', 'B', 'C', 'D'],
        })),
      }),
    });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.cbt-daily-practice')).toContainText('20 questions');
  await page.getByRole('button', { name: /Start Daily Practice/i }).click();
  await expect(page.getByText('Question 1 of 20')).toBeVisible();
  expect(startPayload).toMatchObject({ mode: 'practice', activityType: 'daily', questionCount: 20, subject: 'Use of English' });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /Exit/i }).click();
  await page.getByRole('button', { name: /Start Daily Challenge.*30 questions/i }).click();
  await expect(page.getByText('Question 1 of 30')).toBeVisible();
  expect(startPayload).toMatchObject({ mode: 'practice', activityType: 'daily', questionCount: 30, subject: 'Use of English' });
});

test('daily practice availability is based on the selected subject question count', async ({ page }) => {
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const dailyPractice = page.getByRole('button', { name: /Start Daily Practice/i });
  const dailyChallenge = page.getByRole('button', { name: /Start Daily Challenge.*30 questions/i });

  await page.locator('#cbt-subject-select').selectOption('Chemistry');
  await expect(dailyPractice).toBeDisabled();
  await expect(dailyChallenge).toBeDisabled();

  await page.locator('#cbt-subject-select').selectOption('Physics');
  await expect(dailyPractice).toBeEnabled();
  await expect(dailyChallenge).toBeEnabled();
});

test('students without a signed-in account cannot start any CBT activity', async ({ page }) => {
  // beforeEach seeds a student session for most tests; clear it before app startup
  // so this test exercises the genuinely signed-out first render without an auth-event race.
  await page.addInitScript(() => { localStorage.removeItem('eduken_auth_session'); });
  let startCalls = 0;
  await page.route('**/api/cbt/start*', async route => {
    startCalls += 1;
    await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'Student username required.' }) });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
  await expect(page.getByLabel('Email address')).toHaveCount(0);
  await expect(page.getByLabel('Password')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Start free practice/i })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Try a timed mock/i })).toBeDisabled();
  await expect(page.locator('.cbt-subject-picker button.cbt-primary-button')).toBeDisabled();
  await expect(page.getByRole('button', { name: /Start Daily Practice/i })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Start mixed mock/i })).toBeDisabled();
  expect(startCalls).toBe(0);
});

test('existing anonymous CBT accounts link Google without replacing the student identity', async ({ page }) => {
  await page.route('**/api/cbt/student-profile', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ profile: { username: 'LegacyStudent', created_at: '2026-11-20T00:00:00.000Z' } }),
  }));
  let linkRequest;
  await page.route('**/auth/v1/user/identities/authorize**', async route => {
    linkRequest = {
      method: route.request().method(),
      authorization: route.request().headers().authorization,
      url: route.request().url(),
    };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: '/mock-google-link' }) });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.setItem('eduken_auth_session', JSON.stringify({
      access_token: 'legacy-anonymous-session',
      refresh_token: 'legacy-anonymous-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'legacy-student-id', is_anonymous: true },
    }));
    window.dispatchEvent(new Event('eduken-auth-changed'));
  });
  await expect(page.getByRole('button', { name: /Connect Google and keep my progress/i })).toBeVisible();
  await page.getByRole('button', { name: /Connect Google and keep my progress/i }).click();
  await expect.poll(() => linkRequest?.url).toContain('provider=google');
  expect(linkRequest.method).toBe('GET');
  expect(linkRequest.url).toContain('skip_http_redirect=true');
  expect(linkRequest.authorization).toContain('Bearer legacy-anonymous-session');
  await expect(page).toHaveURL(/mock-google-link/);
});

test('new JAMB subjects appear in practice and mixed-mock selectors', async ({ page }) => {
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#cbt-subject-select')).toBeVisible();
  await expect(page.locator('#cbt-mock-subject-1')).toBeVisible();
  const practiceOptions = await page.locator('#cbt-subject-select option').allTextContents();
  const mockOptions = await page.locator('#cbt-mock-subject-1 option').allTextContents();
  expect(practiceOptions).toContain('Christian Religious Studies (CRS)');
  expect(practiceOptions).toContain('Commerce');
  expect(practiceOptions).toContain('Financial Accounting (Principles of Accounts)');
  expect(mockOptions).toContain('Christian Religious Studies');
  expect(mockOptions).toContain('Commerce');
  expect(mockOptions).toContain('Principles of Accounts');
});

test('CBT question selectors omit the 20-question option', async ({ page }) => {
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#cbt-practice-count')).toHaveValue('40');
  await expect(page.locator('#cbt-practice-count option').evaluateAll(options => options.map(option => Number(option.value)))).resolves.toEqual([40, 50]);
  await expect(page.locator('#cbt-mock-count option').evaluateAll(options => options.map(option => Number(option.value)))).resolves.toEqual([40, 60, 100, 180]);
});

test('student identity gate locks CBT when signed out and unlocks after username is verified', async ({ page }) => {
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/Signed in as @PlaywrightStudent/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Start free practice/i })).toBeEnabled();
  await page.evaluate(() => {
    localStorage.removeItem('eduken_auth_session');
    window.dispatchEvent(new Event('eduken-auth-changed'));
  });
  await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Start free practice/i })).toBeDisabled();
  await page.evaluate(() => {
    localStorage.setItem('eduken_auth_session', JSON.stringify({
      access_token: 'verified-student-session',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'verified-student-id', is_anonymous: false, email: 'student@example.test', app_metadata: { provider: 'google' }, identities: [{ provider: 'google' }] },
    }));
    window.dispatchEvent(new Event('eduken-auth-changed'));
  });
  await expect(page.getByText(/Signed in as @PlaywrightStudent/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Start free practice/i })).toBeEnabled();
});

test('Google-authenticated students claim one unique EDUKEN username', async ({ page }) => {
  let claimed = false;
  await page.route('**/api/cbt/student-profile', route => {
    if (route.request().method() === 'POST') {
      claimed = true;
      return route.fulfill({
        status: 201, contentType: 'application/json',
        body: JSON.stringify({ profile: { username: 'FutureStudent27', created_at: '2026-11-21T00:00:00.000Z' } }),
      });
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ profile: claimed ? { username: 'FutureStudent27', created_at: '2026-11-21T00:00:00.000Z' } : null }),
    });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#cbt-student-username')).toBeVisible();
  await page.locator('#cbt-student-username').fill('FutureStudent27');
  await page.getByRole('button', { name: /Save username/i }).click();
  await expect(page.getByText(/Signed in as @FutureStudent27/i)).toBeVisible();
  expect(claimed).toBe(true);
});

test('CBT blocks local fallback when it cannot supply the 40-question minimum', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/api/cbt/questions*', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    })
  );

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: /Prepare with purpose/i })).toBeVisible();
  await expect(page.getByText(/question bank is currently unavailable.*40-question minimum.*temporarily disabled/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Start free practice/i })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Start mixed mock/i })).toBeDisabled();
  await expect(page.locator('#cbt-practice-count')).toHaveValue('40');

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(
    Math.max(dimensions.document, dimensions.body),
    `CBT page should not overflow horizontally on mobile: ${JSON.stringify(dimensions)}`
  ).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('CBT practice fallback does not start an undersized sample set', async ({ page }) => {
  await page.route('**/functions/v1/eduken-api/api/cbt/questions*', route => route.abort());
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });

  await expect(page.getByText(/published question bank is currently unavailable/i)).toBeVisible();
  await expect(page.locator('#cbt-practice-count')).toHaveValue('40');
  await expect(page.getByRole('button', { name: /Start free practice/i })).toBeDisabled();
});

test('published CBT questions are graded by the server after submission', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept());
  await page.route('**/api/cbt/questions*', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: questionRows('question-uuid', 'Use of English', 40, 'Choose the correct option.', index => index === 0
      ? { A: 'Wrong', B: 'Right', C: 'Also wrong', D: 'Not this one' }
      : { A: 'Choice A', B: 'Choice B', C: 'Choice C', D: 'Choice D' }),
      }),
    })
  );
  await page.route('**/api/cbt/start*', route =>
    route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        attemptToken: 'a'.repeat(64),
        durationSeconds: 900,
        questions: attemptRows('question-uuid', 'Use of English', 40, 'Choose the correct option.', index => index === 0
      ? ['Wrong', 'Right', 'Also wrong', 'Not this one']
      : ['Choice A', 'Choice B', 'Choice C', 'Choice D']),
      }),
    })
  );
  await page.route('**/api/cbt/submit*', async route => {
    const payload = route.request().postDataJSON();
    expect(payload.attemptToken).toBe('a'.repeat(64));
    expect(Object.values(payload.answers)).toContain(1);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        score: 1, total: 40, percent: 2.5, submittedAt: '2026-10-29T06:00:00.000Z',
        review: reviewRows('question-uuid', 'Use of English', 40, 'Choose the correct option.', index => index === 0
      ? ['Wrong', 'Right', 'Also wrong', 'Not this one']
      : ['Choice A', 'Choice B', 'Choice C', 'Choice D'], 'B', 'The second option is correct.'),
      }),
    });
  });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Start free practice/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  await page.locator('.cbt-option').nth(1).click();
  for (let i = 0; i < 39; i += 1) await page.getByRole('button', { name: /Next question/i }).click();
  await expect(page.getByText('Question 40 of 40')).toBeVisible();
  await page.getByRole('button', { name: /Submit practice/i }).click();
  await expect(page.getByText('PRACTICE COMPLETE')).toBeVisible();
  await expect(page.getByText(/^Correct answer:/).first()).toBeVisible();
  await expect(page.getByText('The second option is correct.').first()).toBeVisible();
});


test('timed-out CBT automatically retries a temporary submission failure', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept());
  await page.clock.install();
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ items: questionRows('question-timeout', 'Use of English', 40, 'Choose the correct option.', { A: 'Wrong', B: 'Right', C: 'Also wrong', D: 'Not this one' }) }),
  }));
  await page.route('**/api/cbt/start*', route => route.fulfill({
    status: 201,
    contentType: 'application/json',
    body: JSON.stringify({
      attemptToken: 'b'.repeat(64),
      durationSeconds: 1,
      questions: attemptRows('question-timeout', 'Use of English', 40, 'Choose the correct option.', ['Wrong', 'Right', 'Also wrong', 'Not this one']),
    }),
  }));

  let submissionCount = 0;
  await page.route('**/api/cbt/submit*', async route => {
    submissionCount += 1;
    if (submissionCount === 1) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Temporary network/server failure.' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        score: 1, total: 40, percent: 2.5, submittedAt: new Date(Date.now()).toISOString(),
        review: reviewRows('question-timeout', 'Use of English', 40, 'Choose the correct option.', ['Wrong', 'Right', 'Also wrong', 'Not this one'], 'B', 'The second option is correct.'),
      }),
    });
  });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Start free practice/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  await page.getByRole('button', { name: /Right/ }).click();

  await page.clock.runFor(2_000);
  await expect(page.getByText(/Temporary network\/server failure/i)).toBeVisible();
  await page.clock.runFor(2_500);

  await expect(page.getByText('PRACTICE COMPLETE')).toBeVisible();
  expect(submissionCount).toBe(2);
});


test('hero timed-mock button sends the displayed default question count', async ({ page }) => {
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ items: [{
      id: 'mock-question-1', subject: 'Use of English', question_text: 'Mock question?',
      options: { A: 'A', B: 'B', C: 'C', D: 'D' },
    }] }),
  }));
  let startPayload;
  await page.route('**/api/cbt/start*', async route => {
    startPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        attemptToken: 'c'.repeat(64), durationSeconds: 1800,
        questions: Array.from({ length: startPayload.questionCount }, (_, index) => ({ id: 'mock-question-' + index, subject: 'Use of English', prompt: 'Mock question ' + index + '?', options: ['A', 'B', 'C', 'D'] })),
      }),
    });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Try a timed mock/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  expect(startPayload).toMatchObject({ mode: 'mock', questionCount: 40 });
});


test('manual CBT submission warns before submitting unanswered questions', async ({ page }) => {
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: questionRows('unanswered', 'Use of English', 40, 'Question one?') }),
  }));
  let submitCalls = 0;
  await page.route('**/api/cbt/start*', route => route.fulfill({
    status: 201, contentType: 'application/json',
    body: JSON.stringify({ attemptToken: 'd'.repeat(64), durationSeconds: 900, questions: attemptRows('unanswered', 'Use of English', 40, 'Question one?') }),
  }));
  await page.route('**/api/cbt/submit*', async route => {
    submitCalls += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ score: 0, total: 40, percent: 0, review: reviewRows('unanswered', 'Use of English', 40, 'Question one?') }) });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Start free practice/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  for (let i = 0; i < 39; i += 1) await page.getByRole('button', { name: /Next question/i }).click();
  await expect(page.getByText('Question 40 of 40')).toBeVisible();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: /Submit practice/i }).click();
  await expect(page.getByText('Question 40 of 40')).toBeVisible();
  expect(submitCalls).toBe(0);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /Submit practice/i }).click();
  await expect(page.getByRole('heading', { name: 'Answer review' })).toBeVisible();
  expect(submitCalls).toBe(1);
});


test('Try again preserves the selected timed-mock question count', async ({ page }) => {
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: [{ id: 'timed-q1', subject: 'Use of English', question_text: 'Question?', options: { A: 'A', B: 'B', C: 'C', D: 'D' } }] }),
  }));
  const requestedCounts = [];
  await page.route('**/api/cbt/start*', async route => {
    const count = route.request().postDataJSON().questionCount;
    requestedCounts.push(count);
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
      attemptToken: 'e'.repeat(64), durationSeconds: 1800,
      questions: Array.from({ length: count }, (_, index) => ({ id: 'timed-q-' + index, subject: 'Use of English', prompt: 'Mock question ' + index + '?', options: ['A', 'B', 'C', 'D'] })),
    }) });
  });
  await page.route('**/api/cbt/submit*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    score: 0, total: 40, percent: 0,
    review: Array.from({ length: 40 }, (_, index) => ({ id: 'timed-q-' + index, subject: 'Use of English', prompt: 'Mock question ' + index + '?', options: ['A', 'B', 'C', 'D'], correctOption: 'A', explanation: 'A is correct.' })),
  }) }));
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Try a timed mock/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  for (let i = 0; i < 39; i += 1) await page.getByRole('button', { name: /Next question/i }).click();
  await expect(page.getByText('Question 40 of 40')).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /Submit practice/i }).click();
  await expect(page.getByRole('heading', { name: 'Answer review' })).toBeVisible();
  await page.getByRole('button', { name: /Try again/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  expect(requestedCounts).toEqual([40, 40]);
});

test('CBT Try again preserves the selected mixed-mock question count', async ({ page }) => {
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: [{ id: 'retry-q1', subject: 'Use of English', question_text: 'Choose one.', options: { A: 'A', B: 'B', C: 'C', D: 'D' } }] }),
  }));
  const payloads = [];
  await page.route('**/api/cbt/start*', async route => {
    payloads.push(route.request().postDataJSON());
    const count = payloads[payloads.length - 1].questionCount;
    await route.fulfill({
      status: 201, contentType: 'application/json',
      body: JSON.stringify({ attemptToken: String(payloads.length).repeat(64), durationSeconds: 1800,
        questions: Array.from({ length: count }, (_, index) => ({ id: 'retry-q' + index, subject: 'Use of English', prompt: 'Choose one ' + index + '?', options: ['A', 'B', 'C', 'D'] })) }),
    });
  });
  await page.route('**/api/cbt/submit*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ score: 0, total: 40, percent: 0, review: Array.from({ length: 40 }, (_, index) => ({ id: 'retry-q' + index, subject: 'Use of English', prompt: 'Choose one ' + index + '?', options: ['A', 'B', 'C', 'D'], correctOption: 'A', explanation: 'A is correct.' })) }),
  }));
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.locator('#cbt-mock-count').selectOption('40');
  await page.getByRole('button', { name: /Start mixed mock/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  for (let i = 0; i < 39; i += 1) await page.getByRole('button', { name: /Next question/i }).click();
  await expect(page.getByText('Question 40 of 40')).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /Submit practice/i }).click();
  await expect(page.getByRole('heading', { name: 'Answer review' })).toBeVisible();
  await page.getByRole('button', { name: /Try again/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  expect(payloads.map(item => item.questionCount)).toEqual([40, 40]);
});

test('mixed mock selector starts the exact number of questions selected', async ({ page }) => {
  const requestedCounts = [];
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{
      id: 'available-question', subject: 'Use of English', question_text: 'Available question?',
      options: { A: 'A', B: 'B', C: 'C', D: 'D' },
    }] }),
  }));
  await page.route('**/api/cbt/start*', async route => {
    const payload = route.request().postDataJSON();
    requestedCounts.push(payload.questionCount);
    const questions = Array.from({ length: payload.questionCount }, (_, index) => ({
      id: 'selected-count-' + payload.questionCount + '-' + index,
      subject: index === 0 ? 'Use of English' : payload.subjectCombination[(index - 1) % 3],
      prompt: 'Question ' + (index + 1) + '?',
      options: ['A', 'B', 'C', 'D'],
    }));
    await route.fulfill({
      status: 201, contentType: 'application/json',
      body: JSON.stringify({ attemptToken: 'a'.repeat(64), durationSeconds: 1800, questions }),
    });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const selector = page.locator('#cbt-mock-count');
  const start = page.getByRole('button', { name: /Start mixed mock/i });
  for (const count of [40, 60, 100, 180]) {
    await selector.selectOption(String(count));
    await expect(selector).toHaveValue(String(count));
    await start.click();
    await expect(page.getByText('Question 1 of ' + count)).toBeVisible();
    await page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: /Exit/i }).click();
    await expect(selector).toBeVisible();
  }
  expect(requestedCounts).toEqual([40, 60, 100, 180]);
});

test('subject practice selector starts the exact number of questions selected', async ({ page }) => {
  const requestedCounts = [];
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{
      id: 'available-practice-question', subject: 'Use of English', question_text: 'Available practice question?',
      options: { A: 'A', B: 'B', C: 'C', D: 'D' },
    }] }),
  }));
  await page.route('**/api/cbt/start*', async route => {
    const payload = route.request().postDataJSON();
    requestedCounts.push(payload.questionCount);
    const questions = Array.from({ length: payload.questionCount }, (_, index) => ({
      id: 'practice-count-' + payload.questionCount + '-' + index,
      subject: payload.subject,
      prompt: 'Practice question ' + (index + 1) + '?',
      options: ['A', 'B', 'C', 'D'],
    }));
    await route.fulfill({
      status: 201, contentType: 'application/json',
      body: JSON.stringify({ attemptToken: 'b'.repeat(64), durationSeconds: 900, questions }),
    });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const selector = page.locator('#cbt-practice-count');
  const start = page.locator('.cbt-subject-picker button:not([disabled])');
  for (const count of [40, 50]) {
    await selector.selectOption(String(count));
    await expect(selector).toHaveValue(String(count));
    await start.click();
    await expect(page.getByText('Question 1 of ' + count)).toBeVisible();
    await page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: /Exit/i }).click();
    await expect(selector).toBeVisible();
  }
  expect(requestedCounts).toEqual([40, 50]);
});

test('CBT calculator performs basic arithmetic and closes', async ({ page }) => {
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: questionRows('calc-q', 'Mathematics', 40, 'Calculate.', { A: '1', B: '2', C: '3', D: '4' }) }),
  }));
  await page.route('**/api/cbt/start*', route => route.fulfill({
    status: 201, contentType: 'application/json',
    body: JSON.stringify({ attemptToken: 'd'.repeat(64), durationSeconds: 900,
      questions: attemptRows('calc-q', 'Mathematics', 40, 'Calculate.', ['1', '2', '3', '4']) }),
  }));
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.locator('#cbt-subject-select').selectOption('Mathematics');
  await page.getByRole('button', { name: /Start free practice/i }).click();
  await page.getByRole('button', { name: /Calculator/i }).click();
  const dialog = page.getByRole('dialog', { name: 'Practice calculator' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '2', exact: true }).click();
  await dialog.getByRole('button', { name: '+', exact: true }).click();
  await dialog.getByRole('button', { name: '3', exact: true }).click();
  await dialog.getByRole('button', { name: '=', exact: true }).click();
  await expect(dialog.locator('.cbt-calculator-display')).toHaveText('5');
  await dialog.getByRole('button', { name: 'Close calculator' }).click();
  await expect(dialog).toBeHidden();
});


test('Finish and see results also warns about unanswered questions', async ({ page }) => {
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: questionRows('finish-unanswered', 'Use of English', 40, 'Question?') }),
  }));
  let submitCalls = 0;
  await page.route('**/api/cbt/start*', route => route.fulfill({
    status: 201, contentType: 'application/json',
    body: JSON.stringify({ attemptToken: 'f'.repeat(64), durationSeconds: 900, questions: attemptRows('finish-unanswered', 'Use of English', 40, 'Question?') }),
  }));
  await page.route('**/api/cbt/submit*', async route => {
    submitCalls += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ score: 0, total: 40, percent: 0, review: reviewRows('finish-unanswered', 'Use of English', 40, 'Question?') }) });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Start free practice/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: /Finish and see results/i }).click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  expect(submitCalls).toBe(0);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /Finish and see results/i }).click();
  await expect(page.getByRole('heading', { name: 'Answer review' })).toBeVisible();
  expect(submitCalls).toBe(1);
});


test('subject practice remains available when the initial question list contains only another subject', async ({ page }) => {
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: [{ id: 'biology-only', subject: 'Biology', question_text: 'Biology question?', options: { A: 'A', B: 'B', C: 'C', D: 'D' } }] }),
  }));
  let startPayload;
  await page.route('**/api/cbt/start*', async route => {
    startPayload = route.request().postDataJSON();
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
      attemptToken: 'g'.repeat(64), durationSeconds: 60,
      questions: attemptRows('english-from-server', 'Use of English', 40, 'English question?'),
    }) });
  });
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const startButton = page.getByRole('button', { name: /Start free practice/i });
  await expect(startButton).toBeEnabled();
  await startButton.click();
  await expect(page.getByText('Question 1 of 40')).toBeVisible();
  expect(startPayload).toMatchObject({ mode: 'practice', subject: 'Use of English' });
});

test('signed-in students without a username are blocked while still seeing personal progress', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('eduken_auth_session', JSON.stringify({
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'student-progress-user', email: 'student@example.test', is_anonymous: false, app_metadata: { provider: 'google' }, identities: [{ provider: 'google' }] },
    }));
  });
  await page.route('**/api/cbt/student-profile', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ profile: null }),
  }));
  await page.route('**/api/cbt/attempts', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ items: [
      { mode: 'practice', subject: 'Biology', score: 8, total: 10, submitted_at: '2026-11-20T08:00:00.000Z', duration_seconds: 300 },
      { mode: 'practice', subject: 'Mathematics', score: 6, total: 10, submitted_at: '2026-11-19T08:00:00.000Z', duration_seconds: 360 },
    ] }),
  }));
  await page.route('**/api/cbt/arena/summary', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ summary: null }),
  }));

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Create your free student identity' })).toBeVisible();
  await expect(page.locator('#cbt-student-username')).toBeVisible();
  await expect(page.getByRole('button', { name: /Start free practice/i })).toBeDisabled();
  await expect(page.getByText(/Choose the free, unique username/i)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your progress so far' })).toBeVisible();
  await expect(page.locator('.student-progress-recent-heading').filter({ hasText: 'Recent practice' })).toContainText('2 subjects covered · 2 saved attempts');
  await expect(page.locator('.student-progress-metrics article').filter({ hasText: 'Questions attempted' }).getByText('20', { exact: true })).toBeVisible();
  await expect(page.locator('.student-progress-metrics article').filter({ hasText: 'Overall accuracy' }).getByText('70.0%', { exact: true })).toBeVisible();
  await expect(page.locator('.student-progress-metrics article').filter({ hasText: 'Best 180-question mock' }).getByText('—', { exact: true })).toBeVisible();
  await expect(page.locator('.student-progress-attempt').filter({ hasText: /^Biology/ })).toBeVisible();
  await expect(page.locator('.student-progress-attempt').filter({ hasText: /^Mathematics/ })).toBeVisible();
});


test('Student Arena clearly separates completed-week certificate winners from the live current-week competition', async ({ page }) => {
  await page.route('**/api/cbt/weekly-champions', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ champions: [
      { username_snapshot: 'first_winner', week_start: '2026-12-07', week_end: '2026-12-13', award_rank: 1, score: 153, total: 180, percentage: 85 },
      { username_snapshot: 'second_winner', week_start: '2026-12-07', week_end: '2026-12-13', award_rank: 2, score: 140, total: 180, percentage: 77.78 },
    ] }),
  }));
  await page.route('**/api/cbt/arena/champions', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ champions: [] }),
  }));
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });

  const official = page.getByRole('region', { name: 'Latest completed week official certificate winners' });
  await expect(official.getByRole('heading', { name: "Latest completed week's Top 3 🏆" })).toBeVisible();
  await expect(official).toContainText('@first_winner');
  await expect(official).toContainText('@second_winner');
  await expect(official).toContainText('Awaiting approval');
  await expect(official).toContainText('live standings for the current week');

  const live = page.getByRole('region', { name: "This week's champions" });
  await expect(live).toContainText('Live competition:');
  await expect(live).toContainText('Qualifying 180-question mocks');
});

test('Student Arena displays the three public-safe weekly champion categories', async ({ page }) => {
  await page.route('**/api/cbt/arena/champions', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ champions: [
      { category: 'top-performer', username: 'top_student', score: 170, total: 180, percentage: 94.44, detail: 'Highest qualifying mock score this week', attempts_count: 1 },
      { category: 'most-improved', username: 'rising_student', score: 150, total: 180, percentage: 83.33, detail: 'Improved 16.67 percentage points across this week', attempts_count: 2 },
      { category: 'most-consistent', username: 'steady_student', score: 146, total: 180, percentage: 81.11, detail: 'Average 80.83% across 2 qualifying mocks', attempts_count: 2 },
    ] }),
  }));
  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: "This week's champions 🌟" })).toBeVisible();
  await expect(page.getByText('@top_student')).toBeVisible();
  await expect(page.getByText('@rising_student')).toBeVisible();
  await expect(page.getByText('@steady_student')).toBeVisible();
});


test('mixed mock uses three separate unique subject dropdowns and sends all selections', async ({ page }) => {
  let startPayload;
  await page.route('**/api/cbt/questions*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: [{ id: 'dropdown-q', subject: 'Use of English', question_text: 'Question?', options: { A: 'A', B: 'B', C: 'C', D: 'D' } }] }),
  }));
  await page.route('**/api/cbt/start*', async route => {
    startPayload = route.request().postDataJSON();
    const questions = Array.from({ length: startPayload.questionCount }, (_, index) => ({
      id: 'dropdown-' + index,
      subject: index === 0 ? 'Use of English' : startPayload.subjectCombination[(index - 1) % 3],
      prompt: 'Mixed mock question ' + (index + 1) + '?',
      options: ['A', 'B', 'C', 'D'],
    }));
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
      attemptToken: 'h'.repeat(64), durationSeconds: 1800, questions,
    }) });
  });

  await page.goto('/cbt', { waitUntil: 'domcontentloaded' });
  const subjectOne = page.locator('#cbt-mock-subject-1');
  const subjectTwo = page.locator('#cbt-mock-subject-2');
  const subjectThree = page.locator('#cbt-mock-subject-3');
  await expect(subjectOne).toBeVisible();
  await expect(subjectTwo).toBeVisible();
  await expect(subjectThree).toBeVisible();
  await expect(page.locator('.cbt-mock-subjects input[type="checkbox"]')).toHaveCount(0);

  await subjectOne.selectOption('Biology');
  await subjectTwo.selectOption('Chemistry');
  await subjectThree.selectOption('Physics');
  await expect(subjectOne.locator('option[value="Biology"]')).toBeEnabled();
  await expect(subjectTwo.locator('option[value="Biology"]')).toBeDisabled();
  await expect(subjectThree.locator('option[value="Chemistry"]')).toBeDisabled();

  await page.locator('#cbt-mock-count').selectOption('60');
  await page.getByRole('button', { name: /Start mixed mock/i }).click();
  await expect(page.getByText('Question 1 of 60')).toBeVisible();
  expect(startPayload).toMatchObject({
    mode: 'mock',
    questionCount: 60,
    subjectCombination: ['Biology', 'Chemistry', 'Physics'],
  });
});
