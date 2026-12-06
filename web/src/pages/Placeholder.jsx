import { PageHeader, Empty } from '../components/ui';

export default function Placeholder({ title }) {
  return (
    <>
      <PageHeader title={title} />
      <Empty title="Coming in Phase 8">This page is part of the next build phase.</Empty>
    </>
  );
}
