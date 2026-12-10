export type Floor = {
  id: number;
  name: string;
  tenantName?: string;
  status: string;
  totalBilled: number;
  totalPaid: number;
  remaining: number;
  propertyId?: number | null;
};

export type FloorMenuAction =
  | "view"
  | "edit"
  | "delete"
  | "setting"
  | "collect";

export type Property = {
  id: number;
  name: string;
  address?: string | null;
  createdAt?: string;
};

export type CustomBillItem = {
  id: number;
  billId?: number | null;
  name: string;
  rate: number;
  quantity: number;
};

export type PaymentRecord = {
  id: number;
  billId?: number | null;
  amountPaid: number;
  method?: string | null;
  createdAt?: string;
};
