import * as React from 'react';

export interface IconContext {
  color?: string | undefined;
  size?: string | undefined;
  className?: string | undefined;
  style?: React.CSSProperties | undefined;
  attr?: React.SVGAttributes<SVGElement> | undefined;
}

export const DefaultContext: IconContext = {
  color: undefined,
  size: undefined,
  className: undefined,
  style: undefined,
  attr: undefined,
};

export const IconContext: React.Context<IconContext> =
  React.createContext && React.createContext(DefaultContext);
