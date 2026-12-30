import { demos, type ExampleId } from './projects'

export default function Examples({
  standaloneExample,
  embedded = false,
}: {
  standaloneExample: ExampleId
  embedded?: boolean
}) {
  const Container = embedded ? 'section' : 'main'
  const demo = demos.find((item) => item.id === standaloneExample)
  if (!demo) throw new Error('Unknown example ' + standaloneExample)
  return (
    <Container className="examples-main">
      <header className="ff-demo-heading">
        <div>
          <h1>{demo.title}</h1>
          <p>{demo.description}</p>
        </div>
      </header>
      <div className="examples-stage">{demo.render()}</div>
    </Container>
  )
}
