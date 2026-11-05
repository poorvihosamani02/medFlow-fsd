import React, { useState } from 'react';
import { Resource } from '../../types';
import { apiRequest } from '../../api/client';
import { X, Layers, AlertCircle } from 'lucide-react';

interface Props {
  resource: Resource | null; // null if adding new
  onClose: () => void;
  onSuccess: () => void;
}

export const ResourceModal: React.FC<Props> = ({ resource, onClose, onSuccess }) => {
  const isEditing = !!resource;

  const [name, setName] = useState(resource?.name || '');
  const [category, setCategory] = useState(resource?.category || 'Beds');
  const [totalQuantity, setTotalQuantity] = useState(resource?.total_quantity ?? 10);
  const [availableQuantity, setAvailableQuantity] = useState(resource?.available_quantity ?? 5);
  const [unit, setUnit] = useState(resource?.unit || 'Units');
  const [location, setLocation] = useState(resource?.location || '');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Resource name is required.');
      return;
    }
    if (totalQuantity < 0) {
      setError('Total quantity must be 0 or greater.');
      return;
    }
    if (availableQuantity < 0) {
      setError('Available quantity must be 0 or greater.');
      return;
    }
    if (availableQuantity > totalQuantity) {
      setError('Available quantity cannot exceed total quantity.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (isEditing) {
        await apiRequest(`/api/resources/${resource.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name,
            category,
            total_quantity: totalQuantity,
            available_quantity: availableQuantity,
            unit,
            location,
          }),
        });
      } else {
        await apiRequest('/api/resources', {
          method: 'POST',
          body: JSON.stringify({
            name,
            category,
            total_quantity: totalQuantity,
            available_quantity: availableQuantity,
            unit,
            location,
          }),
        });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save resource.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden animate-fadeIn">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-100 text-teal-800 rounded-lg">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">
                {isEditing ? 'Edit Hospital Resource' : 'Add New Hospital Resource'}
              </h3>
              <p className="text-xs text-slate-500">Track medical equipment, beds, and mobility assets</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Resource Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. ICU Ventilator Type-C"
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              >
                <option value="Beds">Beds</option>
                <option value="Mobility">Mobility</option>
                <option value="Respiratory">Respiratory</option>
                <option value="Cardiac">Cardiac</option>
                <option value="Diagnostic">Diagnostic</option>
                <option value="Specialized">Specialized</option>
                <option value="Other">Other Equipment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit of Measure</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="e.g. Beds, Units, Sets"
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Quantity</label>
              <input
                type="number"
                min="0"
                value={totalQuantity}
                onChange={(e) => setTotalQuantity(parseInt(e.target.value, 10) || 0)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Available Quantity</label>
              <input
                type="number"
                min="0"
                max={totalQuantity}
                value={availableQuantity}
                onChange={(e) => setAvailableQuantity(parseInt(e.target.value, 10) || 0)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Storage Location / Ward</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Floor 2 West Supply Bay"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              {isLoading ? 'Saving...' : isEditing ? 'Update Resource' : 'Create Resource'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
