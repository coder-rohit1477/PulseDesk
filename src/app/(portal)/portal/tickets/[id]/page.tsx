export default async function PortalTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <div>
      <h1 className="text-2xl font-bold">Ticket #{id}</h1>
      <p className="mt-2 text-muted-foreground">Customer ticket view will appear here.</p>
    </div>
  )
}
