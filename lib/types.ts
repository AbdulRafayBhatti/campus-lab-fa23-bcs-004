export type Role = 'student' | 'staff';
export type Resource = {id:string;name:string;description:string;category:string;total_quantity:number;available_quantity:number;condition:string;status:string;image?:string};
export type Page<T> = {data:T[];meta:{page:number;limit:number;total:number;totalPages:number}};
export type LoanStatus = 'pending'|'confirmed'|'completed'|'cancelled';
export type Loan = {id:string;equipment_id:string;quantity:number;status:LoanStatus;expected_return_date:string;created_at:string;equipment?:{id?:string;name:string};student?:{name:string;email?:string};optimistic?:boolean};
export type NewLoan = {equipment_id:string;quantity:number;expected_return_date:string};
