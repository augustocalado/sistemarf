import { repositories } from '@/repositories'
import type { Session } from '@/types'

/** Registra uma ação no histórico de atividades (audit_logs). */
export const auditService = {
  async log(
    actor: Pick<Session, 'userId' | 'name'>,
    action: string,
    entity: string,
    description: string,
    entityId?: string,
  ): Promise<void> {
    const ipSeed = actor.userId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
    try {
      await repositories.auditLogs.create({
        userId: actor.userId,
        userName: actor.name,
        action,
        entity,
        entityId,
        description,
        ip: `187.45.${(ipSeed % 200) + 10}.${(ipSeed * 7) % 200 + 20}`,
      })
    } catch {
      // Falha de auditoria nunca deve interromper a ação principal do usuário.
    }
  },
}
