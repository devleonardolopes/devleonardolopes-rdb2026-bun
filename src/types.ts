export interface TransactionPayload {
  id: string;
  transaction: {
    amount: number;
    installments: number;
    requested_at: string;
  };
  customer: {
    avg_amount: number;
    tx_count_24h: number;
    known_merchants: string[];
  };
  merchant: {
    id: string;
    mcc: string;
    avg_amount: number;
  };
  terminal: {
    is_online: boolean;
    card_present: boolean;
    km_from_home: number;
  };
  last_transaction: {
    timestamp: string;
    km_from_current: number;
  } | null;
}

export interface FraudResponse {
  approved: boolean;
  fraud_score: number;
}

export interface DataStore {
  clusterVectors: Int16Array[];
  clusterLabels: Uint8Array[];
  centroids: Float32Array;
  K: number;
  count: number;
}
