const { deadlineStatus } = require('../../services/document-service/src/serializers');

const DAY = 86400000;
test('deadline status is computed from the date unless done', () => {
  expect(deadlineStatus({ status: 'open', dueDate: new Date(Date.now() + 3 * DAY) })).toBe('open');
  expect(deadlineStatus({ status: 'open', dueDate: new Date(Date.now() - 3 * DAY) })).toBe('overdue');
  expect(deadlineStatus({ status: 'done', dueDate: new Date(Date.now() - 3 * DAY) })).toBe('done');
});
