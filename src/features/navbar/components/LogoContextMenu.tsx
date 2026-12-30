import { Copy, Download } from 'lucide-react';
import { useRouter } from 'next/router';
import { useState } from 'react';
import { toast } from 'sonner';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useClipboard } from '@/hooks/use-clipboard';

const logoSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><linearGradient id="s" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#A6371C"/><stop offset=".5" stop-color="#CE4A2B"/><stop offset="1" stop-color="#E6A12B"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="#1D1815"/><text x="13" y="46" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="#F4EEE3">f</text><circle cx="41" cy="34" r="11" fill="url(#s)"/><rect x="26" y="34" width="30" height="2.4" rx="1.2" fill="#F4EEE3"/><g stroke="#E6A12B" stroke-width="2.2" stroke-linecap="round"><line x1="41" y1="16" x2="41" y2="20"/><line x1="29.5" y1="21" x2="32" y2="23.5"/><line x1="52.5" y1="21" x2="50" y2="23.5"/></g></svg>';

export const LogoContextMenu = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { onCopy: onCopyLogo } = useClipboard(logoSvg);
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  const handleCopyLogo = () => {
    onCopyLogo();
    toast.success('Logo copied');
  };

  const handleDownload = () => {
    window.open('/fow-favicon.svg', '_blank');
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsOpen(true);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      router.push('/earn');
    }
    if (e.button === 0 && isOpen) {
      setIsOpen(false);
    }
  };

  return (
    <div className="hidden md:block">
      <DropdownMenu
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) setIsOpen(false);
        }}
      >
        <DropdownMenuTrigger asChild>
          <div
            className="cursor-pointer"
            onMouseDown={handleMouseDown}
            onContextMenu={handleContextMenu}
          >
            {children}
          </div>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={handleCopyLogo}>
            <Copy className="mr-2 h-4 w-4" />
            Copy logo as SVG
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleDownload}>
            <Download className="mr-2 h-4 w-4" />
            Download logo
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
