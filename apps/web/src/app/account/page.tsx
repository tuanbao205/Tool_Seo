import { Shell } from "../_components/ui";
import { AccountProfile } from "./_components/account-profile";

export default function AccountPage() {
  return (
    <Shell
      title="Hồ sơ & tài khoản"
      description="Thông tin tài khoản nội bộ và trạng thái phiên đăng nhập hiện tại."
    >
      <AccountProfile />
    </Shell>
  );
}
