import {CircuitBoard,Network,Monitor,Activity,Wrench,Boxes} from 'lucide-react';
export function EquipmentIcon({category,name,size=64}:{category:string;name:string;size?:number}){
 const s=(category+' '+name).toLowerCase();
 const Icon=s.includes('micro')||s.includes('arduino')||s.includes('raspberry')?CircuitBoard:s.includes('network')?Network:s.includes('oscilloscope')?Monitor:s.includes('multimeter')||s.includes('generator')?Activity:s.includes('tool')||s.includes('solder')?Wrench:Boxes;
 return <Icon size={size} strokeWidth={1.4} aria-hidden="true"/>;
}
