import { JobQueueService } from '../../src/common/jobs/job-queue.service';
import { MailService } from '../../src/common/mail/mail.service';
import { initSentry, reportError, sentryActive } from '../../src/common/observability/sentry';

describe('file de tâches (repli sans pg-boss)', () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });

  it('JOBS_ENABLED absent : la tâche s’exécute tout de suite, comme avant', async () => {
    delete process.env.JOBS_ENABLED;
    const q = new JobQueueService();
    const seen: unknown[] = [];
    q.register('t', async (d) => { seen.push(d); });
    expect(await q.enqueue('t', { a: 1 })).toBe(false);
    expect(seen).toEqual([{ a: 1 }]);
  });

  it('une tâche qui échoue sur place ne fait pas tomber l’appelant', async () => {
    const q = new JobQueueService();
    q.register('boom', async () => { throw new Error('x'); });
    await expect(q.enqueue('boom', {})).resolves.toBe(false);
  });

  it('tâche inconnue : erreur claire', async () => {
    await expect(new JobQueueService().enqueue('nope', {})).rejects.toThrow(/inconnue/);
  });

  it('file injoignable : repli immédiat et l’option est coupée pour la suite', async () => {
    process.env.JOBS_ENABLED = 'true';
    process.env.DATABASE_URL = 'postgres://x:x@127.0.0.1:1/none';
    const q = new JobQueueService();
    const seen: unknown[] = [];
    q.register('t', async (d) => { seen.push(d); });
    expect(await q.enqueue('t', 1)).toBe(false);
    expect(seen).toEqual([1]);
    expect(q.enabled()).toBe(false);
  }, 30_000);
});

describe('MailService.sendLater', () => {
  it('sans file de tâches : envoi direct sans erreur même si SMTP n’est pas configuré', async () => {
    await expect(new MailService().sendLater({ to: 'a@b.tn', subject: 's', text: 't' })).resolves.toBeUndefined();
  });
  it('avec la file : passe par la tâche mail.send', async () => {
    const jobs = new JobQueueService();
    const mail = new MailService(jobs);
    const send = jest.spyOn(mail, 'send').mockResolvedValue({ messageId: '1' });
    mail.onModuleInit();
    await mail.sendLater({ to: 'a@b.tn', subject: 's', text: 't' });
    expect(send).toHaveBeenCalledWith({ to: 'a@b.tn', subject: 's', text: 't' });
  });
});

describe('Sentry', () => {
  it('sans SENTRY_DSN : inactif et sans effet', () => {
    delete process.env.SENTRY_DSN;
    expect(initSentry()).toBe(false);
    expect(sentryActive()).toBe(false);
    expect(() => reportError(new Error('x'))).not.toThrow();
  });
});
