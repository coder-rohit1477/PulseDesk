export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <div>
      <h1 className="text-2xl font-bold">Edit Article</h1>
      <p className="mt-2 text-muted-foreground">Editing article {id}.</p>
    </div>
  )
}
