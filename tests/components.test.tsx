import {render,screen,fireEvent} from '@testing-library/react';
import BookingForm from '@/components/BookingForm';
import ResourceCard from '@/components/ResourceCard';
import type {Resource} from '@/lib/types';
const resource:Resource={id:'oscilloscope',name:'Digital Oscilloscope',description:'Dual-channel 100 MHz',category:'Electronics',available_quantity:3,total_quantity:6,condition:'good',status:'active'};
test('BookingForm shows validation for empty required fields and does not submit',()=>{
 const submit=jest.fn();render(<BookingForm resources={[resource]} onSubmit={submit}/>);
 fireEvent.click(screen.getByRole('button',{name:'Request equipment loan'}));
 expect(screen.getByRole('alert')).toHaveTextContent('Select equipment, quantity and an expected return date.');
 expect(submit).not.toHaveBeenCalled();
});
test('ResourceCard displays actual availability and links to the resource detail',()=>{
 render(<ResourceCard resource={resource}/>);
 expect(screen.getByText('3 / 6 units')).toBeInTheDocument();
 expect(screen.getByText('Available',{exact:true})).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'View details'})).toHaveAttribute('href','/resources/oscilloscope');
});
