export default async function KBArticlePage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params
  return (
    <div>
      <h1 className="text-2xl font-bold">Article: {slug}</h1>
      <p className="mt-2 text-muted-foreground">Category: {category}</p>
    </div>
  )
}
