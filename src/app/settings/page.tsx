import { BackupSection } from '@/components/settings/BackupSection';
import { StorageStatusCard } from '@/components/settings/StorageStatusCard';

export default function SettingsPage() {
  return (
    <>
      <BackupSection />
      <StorageStatusCard />
    </>
  );
}
