import { AdminMessagesBox } from '@/components/ui/AdminMessagesBox'
import { PageHeader } from '@/components/ui/Misc'

export function MessagesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Minha conta"
        title="Caixa de mensagens"
        subtitle="Acompanhe os comunicados gerais, atualizações do sistema e avisos individuais enviados pela administração."
      />
      <AdminMessagesBox />
    </div>
  )
}
